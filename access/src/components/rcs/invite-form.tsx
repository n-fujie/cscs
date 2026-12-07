"use client";
import { ActionForm, type FormLabels } from "./action-form";

/** Shows the new invitation code once; the server keeps only its hash. */
export function InviteForm({ labels, title, noteLabel, codeLabel }: { labels: FormLabels; title: string; noteLabel: string; codeLabel: string }) {
  return (
    <ActionForm endpoint="/api/v1/rcs/invitations" labels={labels} title={title} fields={[{ name: "note", label: noteLabel, type: "text", maxLength: 200 }]}
      render={(d) => <p className="notice small" role="status">{codeLabel}<br /><code className="mono">{String(d.code ?? "")}</code></p>} />
  );
}
