import { cx } from "../cx";
import { Button, type ButtonVariant } from "./Button";
import { Menu, type MenuItem } from "./Menu";

const TRIGGER: Record<ButtonVariant, string> = {
  primary: "!h-7 !w-7 !rounded-l-none !bg-[var(--c-accent)] !text-[var(--c-on-accent)] hover:brightness-95",
  danger: "!h-7 !w-7 !rounded-l-none bg-[var(--c-raised)] text-[var(--c-danger)] hover:!bg-[var(--c-border)]",
  ghost: "!h-7 !w-7 !rounded-l-none bg-transparent hover:!bg-[var(--c-raised)]",
  secondary: "!h-7 !w-7 !rounded-l-none bg-[var(--c-raised)] hover:!bg-[var(--c-border)]",
};

/** Botón dividido: la acción habitual con un clic y una flecha con sus variantes. `menuLabel` nombra la flecha. */
export function SplitButton({ label, onClick, menuLabel, items, variant = "secondary", className }: { label: string; onClick: () => void; menuLabel: string; items: readonly MenuItem[]; variant?: ButtonVariant; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-px", className)}>
      <Button size="sm" variant={variant} className="!rounded-r-none" onClick={onClick}>{label}</Button>
      <Menu label={menuLabel} icon="collapse" items={items} triggerClassName={TRIGGER[variant]} />
    </span>
  );
}
