import type { NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { reader } from "./sanity";
import { clearFailures, isLocked, recordFailure } from "./lockout";

/**
 * Sign-in stays on the device. There is no idle timeout: staff and admin remain signed in (the cookie is refreshed every
 * time the app is used) until they tap Sign out, or an admin signs them out from Users (that raises the user's
 * `sessionVersion`, which makes every older session invalid on its next request). A session unused for SESSION_DAYS also expires.
 */
export const SESSION_DAYS = 90;

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * SESSION_DAYS, updateAge: 60 * 60 * 24 },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: { username: {}, password: {} },
      async authorize(c) {
        const username = String(c?.username ?? "").toLowerCase();
        const u = await reader.fetch<{ _id: string; name: string; passwordHash: string; sessionVersion?: number } | null>(
          `*[_type=="appUser" && username==$u && status=="active" && !defined(deletedAt)][0]{_id,name,passwordHash,sessionVersion}`,
          { u: username }
        );
        if (!u) return null;
        if (await isLocked(username)) throw new Error("LOCKED"); // too many wrong passwords: nobody gets in until the lock expires
        if (!(await bcrypt.compare(String(c?.password ?? ""), u.passwordHash))) { await recordFailure(username); return null; }
        await clearFailures(username);
        return { id: u._id, name: u.name, sv: u.sessionVersion ?? 0 } as { id: string; name: string; sv: number };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) token.sv = (user as { sv?: number }).sv ?? 0; // remember which "sign-out round" this session was born in
      return token;
    },
    session({ session, token }) {
      const u = session.user as { id?: string; sv?: number };
      u.id = token.sub;
      u.sv = (token.sv as number | undefined) ?? 0;
      return session;
    },
  },
};
