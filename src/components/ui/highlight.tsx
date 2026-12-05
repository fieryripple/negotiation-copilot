import { splitByKeyword } from "@/lib/utils/text";

/** 服务端渲染的命中高亮 */
export function Highlight({
  text,
  keyword,
}: {
  text: string;
  keyword?: string;
}) {
  if (!keyword?.trim()) return <>{text}</>;

  const parts = splitByKeyword(text, keyword);
  return (
    <>
      {parts.map((part, index) =>
        part.hit ? (
          <mark
            key={index}
            className="rounded-[3px] bg-amber-100 px-0.5 text-amber-950"
          >
            {part.text}
          </mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}
