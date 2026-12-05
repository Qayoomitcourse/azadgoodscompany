// Messages are now shown by the global toast in UiKit, so pages do not render them inline.
export default function Msg(_: { e?: string; m?: string }) {
  return null;
}
