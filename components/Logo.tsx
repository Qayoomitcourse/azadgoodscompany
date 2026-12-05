import { LOGO_INNER } from "@/lib/logoMarkup";

/** The Karachi Beach badge: stepped-balcony tower, jali podium, sun and sea. */
export default function Logo({ size = 40, uid = "lg", title = "Karachi Beach" }: { size?: number; uid?: string; title?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width={size} height={size} role="img" aria-label={title}
      dangerouslySetInnerHTML={{ __html: LOGO_INNER.split("__U__").join(uid) }} />
  );
}
