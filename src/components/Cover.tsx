import { useState } from "react";
import { clothColor } from "../format";

interface CoverProps {
  isbn: string;
  title: string;
  author: string;
  className?: string;
}

export function Cover({ isbn, title, author, className }: CoverProps) {
  const [failed, setFailed] = useState(false);
  const clean = isbn.replace(/[^0-9Xx]/g, "");
  const src = clean.length >= 10 ? `https://covers.openlibrary.org/b/isbn/${clean}-M.jpg` : "";
  if (failed || !src) {
    return (
      <span className={`cloth ${className ?? ""}`} style={{ background: clothColor(title) }} aria-hidden="true">
        <span className="cloth-rule" />
        <span className="cloth-title">{title}</span>
        <span className="cloth-author">{author}</span>
        <span className="cloth-rule" />
      </span>
    );
  }
  return (
    <img
      className={className}
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      onLoad={(event) => {
        const image = event.currentTarget;
        if (image.naturalWidth < 2 || image.naturalHeight < 2) setFailed(true);
      }}
    />
  );
}
