import { Button, type ButtonVariant } from "./Button";
import { Menu, type MenuItem } from "./Menu";

/** Botón dividido: la acción habitual con un clic y una flecha con sus variantes. `menuLabel` nombra la flecha. */
export function SplitButton({ label, onClick, menuLabel, items, variant = "secondary" }: { label: string; onClick: () => void; menuLabel: string; items: readonly MenuItem[]; variant?: ButtonVariant }) {
  return (
    <span className="inline-flex items-center gap-px">
      <Button size="sm" variant={variant} className="!rounded-r-none" onClick={onClick}>{label}</Button>
      <Menu label={menuLabel} icon="collapse" items={items} triggerClassName="!h-7 !w-7 !rounded-l-none bg-[var(--c-raised)] hover:!bg-[var(--c-border)]" />
    </span>
  );
}
