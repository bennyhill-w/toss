import { useEffect, useState } from "react";

function Preview({ file }) {
  const [url, setUrl] = useState("");
  const media = /^(image|video)\//.test(file.type);

  useEffect(() => {
    if (!media) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file, media]);

  if (media && url)
    return file.type.startsWith("image/") ? (
      <img src={url} alt="" />
    ) : (
      <video src={`${url}#t=0.1`} muted playsInline preload="metadata" />
    );
  return <b>{file.name.split(".").pop().slice(0, 5)}</b>;
}

// only the top three are drawn, so 50 files don't choke the phone
export default function Stack({ items }) {
  return (
    <div className="stack">
      {items.slice(0, 3).map((item) => (
        <div key={item.id}>
          <Preview file={item.file} />
        </div>
      ))}
    </div>
  );
}
