export function UsefulShelfBadge() {
  return (
    <a
      href="https://usefulshelf.co/?utm_source=tasky.manasbuilds.me&amp;utm_medium=referral&amp;utm_campaign=badge&amp;utm_content=lime"
      target="_blank"
      rel="nofollow noopener"
      className="inline-block transition-opacity hover:opacity-90"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- external SVG badge hosted on usefulshelf.co */}
      <img
        src="https://usefulshelf.co/badge/usefulshelf.svg?theme=lime"
        alt="Featured on UsefulShelf"
        width={248}
        height={66}
        loading="lazy"
        className="block h-11 w-auto"
      />
    </a>
  );
}
