import { useI18n } from "@/lib/i18n";
import { Button } from "./ui/button";
import { Modal } from "./ui/modal";

export function ConfirmModal({
  open,
  onOpenChange,
  title,
  body,
  yes,
  no,
  onYes,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  body: string;
  yes: string;
  no: string;
  onYes: () => void;
}) {
  const { t } = useI18n();
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={title} description={body} closeLabel={t("slip.close")}>
      <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
          {no}
        </Button>
        <Button
          variant="destructive"
          size="lg"
          onClick={() => {
            onYes();
            onOpenChange(false);
          }}
        >
          {yes}
        </Button>
      </div>
    </Modal>
  );
}
