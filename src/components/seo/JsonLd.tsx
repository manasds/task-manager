// Safe JSON-LD script renderer. Escapes `<` so embedded JSON can never close the script tag.

interface JsonLdProps {
  json: string;
}

export function JsonLd({ json }: JsonLdProps) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json.replace(/</g, '\\u003c') }}
    />
  );
}
