import { reader } from "@/lib/sanity";
import { requireUser } from "@/lib/guard";
import { createUser, changeUserStatus, forceSignOut, resetPassword } from "@/app/actions";
import Msg from "@/components/Msg";

type U = { _id: string; name: string; username: string; role: string; status: string };

export default async function Users({ searchParams }: { searchParams: { e?: string; m?: string } }) {
  const me = await requireUser(["admin"]);
  const users = await reader.fetch<U[]>(`*[_type=="appUser" && !defined(deletedAt)] | order(name asc){_id,name,username,role,status}`);
  const act = (id: string, to: string, label: string) => (
    <form action={changeUserStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="to" value={to} /><button className="s">{label}</button></form>
  );
  const reset = (u: U, self: boolean) => (
    <details className="cx">
      <summary className="delbtn" style={{ color: "var(--ac)", borderColor: "var(--ln)" }}>{self ? "Change my password" : "Reset password"}</summary>
      <form action={resetPassword} style={{ flexWrap: "wrap" }}>
        <input type="hidden" name="id" value={u._id} />
        {self && <input name="current" type="password" placeholder="Your current password" autoComplete="current-password" required />}
        <input name="password" type="password" placeholder="New password (8+ characters)" minLength={8} autoComplete="new-password" required />
        <input name="confirm" type="password" placeholder="Type it again" minLength={8} autoComplete="new-password" required />
        <button className="s">{self ? "Save new password" : "Set new password"}</button>
        {!self && <p className="k" style={{ width: "100%", margin: 0 }}>{u.name} is signed out of every device and must use this new password. Tell them the password yourself.</p>}
      </form>
    </details>
  );
  return (
    <>
      <Msg e={searchParams.e} m={searchParams.m} />
      <div className="card">
        <h2>Users</h2>
        <p className="k">Staff and admin stay signed in on their phone until they tap Sign out. You can end anyone&apos;s sign-in from here; they must enter their password again.</p>
        {users.map((u) => (
          <div className="row" key={u._id}>
            <div>{u.name} <span className="k">({u.status})</span><small>@{u.username} · {u.role}</small>{reset(u, u._id === me._id)}</div>
            {u._id === me._id ? <span className="k">you</span> : (
              <div style={{ display: "flex", gap: 6 }}>
                {act(u._id, u.status === "blocked" ? "active" : "blocked", u.status === "blocked" ? "Unblock" : "Block")}
                {u.status === "active" && <form action={forceSignOut}><input type="hidden" name="id" value={u._id} /><button className="s">Sign out</button></form>}
                {act(u._id, "deleted", "Delete")}
              </div>
            )}
          </div>
        ))}
      </div>
      <form action={forceSignOut} className="card">
        <h2>Sign out everyone else</h2>
        <input type="hidden" name="all" value="1" />
        <p className="k">Use this if a phone is lost or shared by mistake. You stay signed in.</p>
        <button className="s">Sign out all other users</button>
      </form>
      <form action={createUser} className="card">
        <h2>Create user</h2>
        <div className="two">
          <div><label htmlFor="name">Name</label><input id="name" name="name" required /></div>
          <div><label htmlFor="username">Username</label><input id="username" name="username" required /></div>
          <div><label htmlFor="password">Password (8+ characters)</label><input id="password" name="password" type="password" minLength={8} required /></div>
          <div><label htmlFor="role">Role</label><select id="role" name="role"><option value="staff">Staff (receipts and cash)</option><option value="admin">Admin (everything)</option></select></div>
        </div>
        <button>Create user</button>
      </form>
    </>
  );
}
