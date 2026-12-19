"use client";

import { useRouter } from "next/navigation";
import { CornerDownLeft, Search, UsersRound, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { dashboardNavIcons, type IconName } from "@/components/dashboard-shell-client";
import { filterStaffNavigationItems } from "@/lib/staff-navigation";
import { cn } from "@/lib/utils";

export type QuickJumpItem = {
  group: string;
  href: string;
  icon: IconName;
  keywords?: string;
  label: string;
};

type QuickJumpAction = {
  group: string;
  href: string;
  icon: IconName | "people-search";
  key: string;
  label: string;
};

export function QuickJump({
  items,
  peopleSearchHref,
}: {
  items: QuickJumpItem[];
  peopleSearchHref: string;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const titleId = useId();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const actions = useMemo<QuickJumpAction[]>(() => {
    const matched: QuickJumpAction[] = filterStaffNavigationItems(items, query).map((item) => ({
      group: item.group,
      href: item.href,
      icon: item.icon,
      key: `${item.group}:${item.href}:${item.label}`,
      label: item.label,
    }));
    const trimmed = query.trim();
    if (trimmed.length >= 2) {
      matched.push({
        group: "ทางลัดค้นหา",
        href: `${peopleSearchHref}?q=${encodeURIComponent(trimmed)}`,
        icon: "people-search",
        key: `people-search:${trimmed}`,
        label: `ค้นหา “${trimmed}” ในฐานข้อมูลบุคคล`,
      });
    }
    return matched;
  }, [items, peopleSearchHref, query]);

  const safeActiveIndex = actions.length ? Math.min(activeIndex, actions.length - 1) : -1;

  function openDialog() {
    const dialog = dialogRef.current;
    if (!dialog) return;
    setQuery("");
    setActiveIndex(0);
    if (!dialog.open) dialog.showModal();
    setOpen(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  function navigateTo(href: string) {
    closeDialog();
    router.push(href);
  }

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (dialogRef.current?.open) {
          closeDialog();
        } else {
          openDialog();
        }
      }
    }
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!actions.length) return;
      setActiveIndex((current) => (current + 1) % actions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!actions.length) return;
      setActiveIndex((current) => (current - 1 + actions.length) % actions.length);
    } else if (event.key === "Enter" && safeActiveIndex >= 0 && actions[safeActiveIndex]) {
      event.preventDefault();
      navigateTo(actions[safeActiveIndex].href);
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeDialog();
    }
  }

  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label="ค้นหาเมนูและทางลัด"
        className="inline-flex h-11 min-w-11 items-center justify-center gap-3 rounded-lg border border-input bg-surface-strong px-2.5 text-sm text-muted-foreground transition-colors hover:border-brand-border-strong hover:bg-brand-soft/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:min-w-52 lg:justify-between lg:px-3"
        onClick={openDialog}
        ref={triggerRef}
        title="ค้นหาเมนู (Ctrl+K)"
        type="button"
      >
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <Search aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span className="hidden lg:inline">ค้นหาเมนู…</span>
        </span>
        <kbd className="hidden shrink-0 whitespace-nowrap rounded border border-border bg-card px-1.5 py-0.5 font-sans text-xs font-medium text-muted-foreground xl:inline">
          Ctrl K
        </kbd>
      </button>

      <dialog
        aria-labelledby={titleId}
        className="campus-command fixed inset-x-0 top-12 mx-auto w-[min(36rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-2xl border-0 bg-card p-0 text-card-foreground shadow-[0_24px_70px_rgb(24_34_56/22%)] sm:top-20"
        onClick={(event) => {
          if (event.target === dialogRef.current) closeDialog();
        }}
        onClose={() => {
          setOpen(false);
          setQuery("");
          setActiveIndex(0);
          triggerRef.current?.focus();
        }}
        ref={dialogRef}
      >
        <h2 className="sr-only" id={titleId}>
          ค้นหาเมนูและทางลัด
        </h2>
        <div className="flex items-center gap-2 border-b border-border px-3 py-2 transition-colors focus-within:border-brand sm:px-4">
          <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
          <input
            aria-activedescendant={safeActiveIndex >= 0 ? `${listId}-opt-${safeActiveIndex}` : undefined}
            aria-autocomplete="list"
            aria-controls={listId}
            aria-expanded={open}
            autoComplete="off"
            className="h-11 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:outline-none sm:text-sm"
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="พิมพ์ชื่อเมนู เช่น เช็คชื่อ, เลขที่, SDQ, ตั้งค่า…"
            ref={inputRef}
            role="combobox"
            type="text"
            value={query}
          />
          {query ? (
            <button
              aria-label="ล้างคำค้นหา"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => {
                setQuery("");
                setActiveIndex(0);
                inputRef.current?.focus();
              }}
              type="button"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          ) : null}
          <button
            aria-label="ปิดหน้าต่างค้นหาเมนู"
            className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-strong px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={closeDialog}
            type="button"
          >
            <span className="hidden sm:inline">Esc</span>
            <X aria-hidden="true" className="h-4 w-4 sm:hidden" />
          </button>
        </div>

        <ul
          aria-label="ผลการค้นหาเมนู"
          className="max-h-[min(24rem,55dvh)] space-y-0.5 overflow-y-auto overscroll-contain p-2"
          id={listId}
          role="listbox"
        >
          {actions.length ? (
            actions.map((action, index) => {
              const active = index === safeActiveIndex;
              const Icon = action.icon === "people-search" ? UsersRound : dashboardNavIcons[action.icon];
              return (
                <li
                  aria-selected={active}
                  className={cn(
                    "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                    active
                      ? "bg-brand-soft text-brand-foreground"
                      : "text-foreground hover:bg-surface-strong",
                  )}
                  id={`${listId}-opt-${index}`}
                  key={action.key}
                  onClick={() => navigateTo(action.href)}
                  onMouseEnter={() => setActiveIndex(index)}
                  role="option"
                >
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                      active ? "bg-card text-brand" : "bg-surface-strong text-muted-foreground",
                    )}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{action.label}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{action.group}</span>
                  {active ? (
                    <CornerDownLeft aria-hidden="true" className="hidden h-3.5 w-3.5 shrink-0 text-brand sm:block" />
                  ) : null}
                </li>
              );
            })
          ) : (
            <li className="px-4 py-8 text-center text-sm text-muted-foreground" role="presentation">
              ไม่พบเมนูที่ตรงกับคำค้นหา ลองพิมพ์อย่างน้อย 2 ตัวอักษรเพื่อค้นหาในฐานข้อมูลบุคคล
            </li>
          )}
        </ul>

        <div className="hidden items-center justify-between border-t border-border bg-surface-strong px-4 py-2 text-xs text-muted-foreground sm:flex">
          <span>↑↓ เลือก · Enter เปิด · Esc ปิด</span>
          <span>{actions.length.toLocaleString("th-TH")} รายการ</span>
        </div>
      </dialog>
    </>
  );
}
