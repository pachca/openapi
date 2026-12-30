import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Attachment, Facts, FileInput, confirm } from "@pachca/app-react/ui";
import type { FileId, Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} КБ` : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} МБ`);

type Props = {
  request: { _id: Id<"requests">; invoice?: FileId };
  /** Приложить новый: любой сотрудник, в любом этапе */
  canAttach: boolean;
  /** Убрать приложенный */
  canRemove: boolean;
};

/** Счёт или чек: приложенный скачивают нажатием, у заявки без счёта файл выбирают в поле. */
export function Invoice({ request, canAttach, canRemove }: Props) {
  const invoiceResult = useQuery(api.requests.invoice, request.invoice ? { id: request._id } : "skip");
  const setInvoice = useMutation(api.requests.setInvoice);

  if (invoiceResult && invoiceResult.isErr()) return <ErrorScreen error={invoiceResult.error} />;
  const invoice = invoiceResult?.value;
  const remove = async () => {
    const yes = await confirm({ title: "Убрать счёт", text: "Файл удалится, вместо него можно будет приложить другой.", confirm: "Убрать", danger: true });
    if (yes) return setInvoice({ id: request._id, file: null });
  };

  if (!request.invoice) {
    if (!canAttach) return null;
    return (
      <FileInput
        label="Счёт или чек"
        hideLabel // на кнопке и так написано, что приложить
        button="Приложить счёт"
        accept=".pdf,.png,.jpg,.jpeg"
        maxSize={10 * 1024 * 1024}
        onFile={async (file, upload) => {
          const idResult = await pachca.files.upload(api.requests.invoiceUpload, file, upload);
          if (idResult.isErr()) return idResult;
          const id = idResult.value;
          return setInvoice({ id: request._id, file: id });
        }}
      />
    );
  }
  if (!invoice) return null; // загружается или файл уже убрали
  return (
    <Facts
      items={[
        {
          label: "Счёт или чек",
          value: <Attachment name={invoice.name} size={size(invoice.size)} onOpen={() => pachca.download(invoice.url)} onRemove={canRemove ? remove : undefined} />,
        },
      ]}
    />
  );
}
