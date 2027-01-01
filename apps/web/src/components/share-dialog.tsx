import { useEffect, useRef, useState } from "react";
import { fileName, save } from "@/lib/draw";
import { useLanguage } from "@/lib/i18n";
import { drawShareCard, type CardData } from "@/lib/share-card";
import { Icon } from "./icons";
import { primary, secondary } from "./ui";

const canShare = (file: File) => !!navigator.canShare?.({ files: [file] });

/** Shows a result as an image to send on. Mounted only while it is open. */
export const ShareDialog = ({
  card,
  onClose,
}: {
  card: CardData;
  onClose: () => void;
}) => {
  const { t } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  // Live updates re-render the page behind, the card stays as it was opened.
  const [data] = useState(card);
  const [image, setImage] = useState<{ file: File; url: string }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    let url: string | undefined;
    let closed = false;
    drawShareCard(data).then(
      (blob) => {
        if (closed) return;
        url = URL.createObjectURL(blob);
        const name = `${fileName(data.name, data.eventName)}.png`;
        setImage({ file: new File([blob], name, { type: "image/png" }), url });
      },
      (error) => {
        console.error(error);
        if (!closed) setFailed(true);
      }
    );
    return () => {
      closed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [data]);

  const share = async (file: File) => {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      // Closing the share sheet is not a failure.
      if ((error as Error).name !== "AbortError") setFailed(true);
    }
  };

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label={t.shareResult}
      className="bg-paper text-ink backdrop:bg-ink/70 m-auto w-[min(360px,calc(100vw-32px))] rounded-lg p-4"
    >
      <div className="mb-3 flex items-center">
        <h2 className="display grow text-[26px]">{t.shareResult}</h2>
        <button
          type="button"
          aria-label={t.close}
          onClick={() => dialog.current?.close()}
          className="hover:bg-wash -my-2 -mr-2 flex size-11 items-center justify-center rounded-lg"
        >
          <Icon name="close" />
        </button>
      </div>
      <div
        className="mx-auto aspect-9/16 max-h-[56dvh] overflow-hidden rounded"
        style={{ background: data.section.base }}
      >
        {image && (
          <img
            src={image.url}
            alt={t.cardAlt(data.name, data.headline)}
            className="size-full"
          />
        )}
      </div>
      {failed && (
        <p role="alert" className="mt-3">
          {t.shareFailed}
        </p>
      )}
      <div className="mt-4 flex flex-col gap-2">
        {image && canShare(image.file) && (
          <button type="button" className={primary} onClick={() => share(image.file)}>
            <Icon name="share" />
            {t.share}
          </button>
        )}
        <button
          type="button"
          disabled={!image}
          className={image && canShare(image.file) ? secondary : primary}
          onClick={() => image && save(image.file, image.file.name)}
        >
          <Icon name="download" />
          {t.saveImage}
        </button>
      </div>
    </dialog>
  );
};
