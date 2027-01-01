import { useState, useSyncExternalStore, type ReactNode } from "react";
import useSWRImmutable from "swr/immutable";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n";
import {
  alertSupport,
  follow,
  isFollowing,
  subscribeToFollows,
  unfollow,
  type Subject,
} from "@/lib/push";
import { cn } from "@/lib/utils";
import { Icon } from "./icons";

/** The server's push key, or null where alerts aren't set up. */
export const useAlertKey = () =>
  useSWRImmutable("push-key", () =>
    api.push.key
      .$get()
      .then((r) => r.json())
      .then((r) => r.key)
  ).data;

export const FollowButton = ({
  subject,
  id,
  className,
  children,
  labels,
}: {
  subject: Subject;
  id: number;
  className?: string;
  children?: ReactNode;
  labels?: [off: string, on: string];
}) => {
  const { t, language } = useLanguage();
  const serverKey = useAlertKey();
  const following = useSyncExternalStore(subscribeToFollows, () =>
    isFollowing(subject, id)
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  if (!serverKey) return null;

  const toggle = async () => {
    const support = alertSupport();
    if (support !== "ok") {
      setProblem(support === "ios" ? t.alertsIos : t.alertsUnsupported);
      return;
    }
    setBusy(true);
    setProblem(undefined);
    try {
      if (following) await unfollow(subject, id);
      else if (!(await follow(subject, id, language, serverKey))) {
        setProblem(t.alertsDenied);
      }
    } catch (error) {
      console.error(error);
      setProblem(t.alertsFailed);
    }
    setBusy(false);
  };

  const [off, on] = labels ?? [t.follow, t.following];
  return (
    <>
      <button
        type="button"
        aria-pressed={following}
        disabled={busy}
        onClick={toggle}
        className={cn(
          "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-[15px] leading-tight font-semibold disabled:opacity-60",
          following ? "bg-ink text-paper" : "bg-wash text-ink hover:bg-line",
          className
        )}
      >
        {children}
        <Icon name={following ? "check" : "bell"} size={20} />
        {following ? on : off}
      </button>
      {problem && (
        <p role="alert" className="w-full basis-full text-sm">
          {problem}
        </p>
      )}
    </>
  );
};
