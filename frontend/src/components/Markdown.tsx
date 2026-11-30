import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import clsx from "clsx";

export default function Markdown({ text, streaming }: { text: string; streaming?: boolean }) {
  return (
    <div className={clsx("prose-dv", streaming && "typing-caret")}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
    </div>
  );
}
