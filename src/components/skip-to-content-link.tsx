"use client";

export function SkipToContentLink() {
  function moveToMainContent(event: React.MouseEvent<HTMLAnchorElement>) {
    const target = document.getElementById("main-content");
    if (!target) return;

    event.preventDefault();
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}#main-content`,
    );
  }

  return (
    <a
      className="fixed left-4 top-4 z-[100] -translate-y-24 rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background shadow-md transition-transform focus:translate-y-0 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
      href="#main-content"
      onClick={moveToMainContent}
    >
      ข้ามไปยังเนื้อหาหลัก
    </a>
  );
}
