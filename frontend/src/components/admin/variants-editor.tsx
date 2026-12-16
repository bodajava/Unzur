"use client";

import Image from "next/image";
import { useState } from "react";
import { ChevronDown, Plus, RotateCcw, SlidersHorizontal, Sparkles, Trash2 } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/format";
import { useAddVariant, useDeleteVariant, useUpdateVariant } from "@/lib/admin/api";
import type { AdminImage, AdminVariant } from "@/lib/admin/types";
import { errorMessage } from "@/lib/api/errors";
import { colorOf, imageIdOf } from "@/lib/colors";
import {
  CUSTOM_WHEEL_BG,
  DEFAULT_CUSTOM_SIZES,
  MAX_CUSTOM_SIZES,
  MAX_CUSTOM_SIZE_CM,
  MIN_CUSTOM_SIZE_CM,
  customSizesOf,
  isCustomVariant,
  type CustomSizeOption,
} from "@/lib/custom-option";
import { MONEY, toEgp, toPiasters } from "./money";
import { TableCard } from "./ui";

interface SizeDraft {
  widthCm: string;
  heightCm: string;
  label: string;
  labelAr: string;
  hint: string;
  hintAr: string;
  price: string;
}

interface Row {
  name: string;
  nameAr: string;
  sku: string;
  price: string;
  sale: string;
  stock: string;
  isActive: boolean;
  /** "#rrggbb", or "" for none (unused when isCustom is true). */
  color: string;
  /** The version's own product photo, or "" for the main photo. */
  imageId: string;
  /** True when customers pick their own color and dimensions. */
  isCustom: boolean;
  customSizes: SizeDraft[];
}

const toSizeDraft = (s: CustomSizeOption): SizeDraft => ({
  widthCm: String(s.widthCm),
  heightCm: String(s.heightCm),
  label: s.label,
  labelAr: s.labelAr ?? "",
  hint: s.hint ?? "",
  hintAr: s.hintAr ?? "",
  price: s.price !== undefined ? toEgp(s.price) : "",
});

const defaultSizeDrafts = (): SizeDraft[] => DEFAULT_CUSTOM_SIZES.map(toSizeDraft);

const fromVariant = (v: AdminVariant): Row => {
  const custom = isCustomVariant(v.attributes);
  return {
    name: v.name,
    nameAr: v.nameAr ?? "",
    sku: v.sku,
    price: toEgp(v.price),
    sale: toEgp(v.salePrice),
    stock: String(v.stock),
    isActive: v.isActive,
    color: custom ? "" : colorOf(v.attributes),
    imageId: imageIdOf(v.attributes),
    isCustom: custom,
    customSizes: custom ? customSizesOf(v.attributes).map(toSizeDraft) : [],
  };
};

const EMPTY: Row = {
  name: "",
  nameAr: "",
  sku: "",
  price: "",
  sale: "",
  stock: "0",
  isActive: true,
  color: "",
  imageId: "",
  isCustom: false,
  customSizes: [],
};

const isDimValid = (raw: string) => {
  if (!/^\d{1,3}$/.test(raw.trim())) return false;
  const n = Number(raw.trim());
  return n >= MIN_CUSTOM_SIZE_CM && n <= MAX_CUSTOM_SIZE_CM;
};

function validCustomSizes(sizes: SizeDraft[]): boolean {
  if (!sizes.length || sizes.length > MAX_CUSTOM_SIZES) return false;
  const seen = new Set<string>();
  for (const s of sizes) {
    if (!isDimValid(s.widthCm) || !isDimValid(s.heightCm)) return false;
    const key = `${Number(s.widthCm.trim())}x${Number(s.heightCm.trim())}`;
    if (seen.has(key)) return false;
    seen.add(key);
    if (!s.label.trim() || s.label.trim().length > 40) return false;
    if (s.labelAr.trim().length > 40) return false;
    if (s.hint.trim().length > 80 || s.hintAr.trim().length > 80) return false;
    if (s.price.trim() && !MONEY.test(s.price.trim())) return false;
  }
  return true;
}

function serializeSizes(sizes: SizeDraft[]): CustomSizeOption[] {
  return sizes.map((s) => {
    const widthCm = Number(s.widthCm.trim());
    const heightCm = Number(s.heightCm.trim());
    return {
      widthCm,
      heightCm,
      ...(widthCm === heightCm ? { sizeCm: widthCm } : {}),
      label: s.label.trim(),
      ...(s.labelAr.trim() ? { labelAr: s.labelAr.trim() } : {}),
      ...(s.hint.trim() ? { hint: s.hint.trim() } : {}),
      ...(s.hintAr.trim() ? { hintAr: s.hintAr.trim() } : {}),
      ...(s.price.trim() ? { price: toPiasters(s.price.trim()) } : {}),
    };
  });
}

/** The version's other attributes kept as they are, with colour, photo, and Customize updated. */
function withAttributes(
  attributes: Record<string, unknown> | null | undefined,
  row: Pick<Row, "color" | "imageId" | "isCustom" | "customSizes">,
): Record<string, unknown> | null {
  const next: Record<string, unknown> = { ...(attributes ?? {}) };
  delete next.color;
  delete next.imageId;
  delete next.custom;
  delete next.customSizes;
  if (row.imageId) next.imageId = row.imageId;
  if (row.isCustom) {
    next.custom = true;
    next.customSizes = serializeSizes(row.customSizes);
  } else if (row.color) {
    next.color = row.color;
  }
  return Object.keys(next).length ? next : null;
}

/** Thumbnail button that opens the product's photos; picking one makes it this version's photo. */
function PhotoPick({ images, value, onChange }: { images: AdminImage[]; value: string; onChange: (id: string) => void }) {
  const { t } = useI18n();
  const tp = t.admin.product;
  const [open, setOpen] = useState(false);
  const current = images.find((i) => i.id === value);
  if (!images.length) {
    return <span className="text-center text-xs leading-tight text-muted" title={tp.needPhotos}>—</span>;
  }
  return (
    <div className="relative flex items-center justify-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={current ? `${tp.variantPhoto}: ${current.altText ?? ""}` : tp.pickPhoto}
        title={current ? tp.variantPhoto : tp.noPhoto}
        className={`relative size-10 overflow-hidden rounded-lg border-2 ${current ? "border-ink/30" : "border-dashed border-ink/40"}`}
      >
        {current ? (
          <Image src={current.url} alt="" fill sizes="40px" className="object-cover" />
        ) : (
          <span aria-hidden="true" className="text-xs text-muted">+</span>
        )}
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tp.pickPhoto}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 grid place-items-center bg-ink/45 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-ink/12 bg-canvas p-4 shadow-2xl dark:border-white/12"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-ink">{tp.pickPhoto}</p>
              <button type="button" onClick={() => setOpen(false)} className="ad-btn-ghost h-7 px-2 text-xs">
                {t.common.close}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  aria-pressed={img.id === value}
                  aria-label={img.altText ?? tp.variantPhoto}
                  onClick={() => {
                    onChange(img.id);
                    setOpen(false);
                  }}
                  className={`relative aspect-square overflow-hidden rounded-xl ${
                    img.id === value ? "ring-2 ring-blue ring-offset-2 ring-offset-canvas dark:ring-pale" : "opacity-85 hover:opacity-100"
                  }`}
                >
                  <Image src={img.url} alt="" fill sizes="120px" className="object-cover" />
                </button>
              ))}
            </div>
            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className="ad-btn-ghost mt-3 h-8 w-full text-xs"
              >
                {tp.noPhoto}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Quick picks; any other colour comes from the picker. */
const PRESETS = ["#111111", "#f4f1ea", "#d1342f", "#1b44ff", "#1f9d55", "#f5b301", "#8b5a2b", "#9aa0a6"];

const cell = "ad-input h-8 px-2.5";

function valid(r: Row) {
  return (
    r.name.trim().length > 0 &&
    r.sku.trim().length > 0 &&
    MONEY.test(r.price) &&
    (!r.sale || (MONEY.test(r.sale) && toPiasters(r.sale) < toPiasters(r.price))) &&
    /^\d{1,7}$/.test(r.stock) &&
    (!r.isCustom || validCustomSizes(r.customSizes))
  );
}

/** Inline editor for custom width × height dimensions (cm) inside a Customize version row. */
function CustomSizesEditor({
  sizes,
  onChange,
}: {
  sizes: SizeDraft[];
  onChange: (next: SizeDraft[]) => void;
}) {
  const { t } = useI18n();
  const tp = t.admin.product;
  const maxDim = Math.max(22, ...sizes.flatMap((s) => [Number(s.widthCm) || 0, Number(s.heightCm) || 0]));

  const updateAt = (index: number, patch: Partial<SizeDraft>) =>
    onChange(sizes.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  const addSize = () => {
    const nums = sizes.map((s) => Math.max(Number(s.widthCm) || 0, Number(s.heightCm) || 0)).filter((n) => n >= MIN_CUSTOM_SIZE_CM);
    const nextDim = Math.min(MAX_CUSTOM_SIZE_CM, (nums.length ? Math.max(...nums) : 20) + 4);
    onChange([
      ...sizes,
      { widthCm: String(nextDim), heightCm: String(nextDim), label: `${nextDim}×${nextDim}`, labelAr: "", hint: "", hintAr: "", price: "" },
    ]);
  };

  const sizesOk = validCustomSizes(sizes);

  return (
    <div className="mt-3 rounded-xl border border-blue/20 bg-canvas/75 p-3.5 dark:border-pale/20 dark:bg-white/[0.03]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-ink">{tp.customSizesTitle}</p>
          <p className="text-[11px] text-muted">{tp.customSizesHint}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onChange(defaultSizeDrafts())}
            className="ad-btn-ghost h-7 px-2 text-xs"
          >
            <RotateCcw className="size-3" aria-hidden /> {tp.resetCustomSizes}
          </button>
          {sizes.length < MAX_CUSTOM_SIZES && (
            <button type="button" onClick={addSize} className="ad-btn h-7 px-2.5 text-xs">
              <Plus className="size-3" aria-hidden /> {tp.addCustomSize}
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 hidden grid-cols-[10rem_1fr_1.15fr_6rem_2rem] gap-2 px-1 text-[11px] text-muted sm:grid">
        <span>{tp.customSizeCm}</span>
        <span>{tp.customSizeLabel} / {tp.customSizeLabelAr}</span>
        <span>{tp.customSizeNote} / {tp.customSizeNoteAr}</span>
        <span>{tp.customSizePrice}</span>
        <span />
      </div>

      <ul className="mt-1.5 space-y-2">
        {sizes.map((s, idx) => {
          const wOk = isDimValid(s.widthCm);
          const hOk = isDimValid(s.heightCm);
          const wVal = Number(s.widthCm);
          const hVal = Number(s.heightCm);
          const key = wOk && hOk ? `${wVal}x${hVal}` : "";
          const dup = Boolean(
            key && sizes.filter((x) => isDimValid(x.widthCm) && isDimValid(x.heightCm) && `${Number(x.widthCm)}x${Number(x.heightCm)}` === key).length > 1,
          );
          const boxW = wOk ? Math.max(8, Math.round((wVal / maxDim) * 24)) : 14;
          const boxH = hOk ? Math.max(8, Math.round((hVal / maxDim) * 24)) : 14;
          return (
            <li
              key={idx}
              className="grid grid-cols-2 items-center gap-2 rounded-lg border border-ink/8 bg-panel/70 p-2 sm:grid-cols-[10rem_1fr_1.15fr_6rem_2rem] dark:border-white/8"
            >
              <div className="col-span-2 flex items-center gap-1.5 sm:col-span-1">
                <span
                  aria-hidden
                  className="grid size-7 shrink-0 place-items-center rounded border border-ink/12 bg-canvas"
                  title={wOk && hOk ? `${wVal} × ${hVal} cm` : undefined}
                >
                  <span
                    className="rounded-[2px] border border-blue/70 bg-blue/15"
                    style={{ width: boxW, height: boxH }}
                  />
                </span>
                <input
                  aria-label={`${tp.customSizeCm} (W)`}
                  value={s.widthCm}
                  onChange={(e) => updateAt(idx, { widthCm: e.target.value })}
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="14"
                  aria-invalid={!wOk || dup ? true : undefined}
                  className={`${cell} w-full px-1.5 text-center`}
                />
                <span aria-hidden className="text-xs text-muted">×</span>
                <input
                  aria-label={`${tp.customSizeCm} (H)`}
                  value={s.heightCm}
                  onChange={(e) => updateAt(idx, { heightCm: e.target.value })}
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="10"
                  aria-invalid={!hOk || dup ? true : undefined}
                  className={`${cell} w-full px-1.5 text-center`}
                />
              </div>

              <div className="grid grid-cols-2 gap-1">
                <input
                  aria-label={tp.customSizeLabel}
                  value={s.label}
                  onChange={(e) => updateAt(idx, { label: e.target.value })}
                  placeholder="Medium"
                  lang="en"
                  dir="ltr"
                  aria-invalid={!s.label.trim() ? true : undefined}
                  className={cell}
                />
                <input
                  aria-label={tp.customSizeLabelAr}
                  value={s.labelAr}
                  onChange={(e) => updateAt(idx, { labelAr: e.target.value })}
                  placeholder="وسط"
                  lang="ar"
                  dir="rtl"
                  className={cell}
                />
              </div>

              <div className="col-span-2 grid grid-cols-2 gap-1 sm:col-span-1">
                <input
                  aria-label={tp.customSizeNote}
                  value={s.hint}
                  onChange={(e) => updateAt(idx, { hint: e.target.value })}
                  placeholder="Wide · 14 × 10 cm"
                  lang="en"
                  dir="ltr"
                  className={cell}
                />
                <input
                  aria-label={tp.customSizeNoteAr}
                  value={s.hintAr}
                  onChange={(e) => updateAt(idx, { hintAr: e.target.value })}
                  placeholder="مستطيل · 14 × 10 سم"
                  lang="ar"
                  dir="rtl"
                  className={cell}
                />
              </div>

              <input
                aria-label={tp.customSizePrice}
                value={s.price}
                onChange={(e) => updateAt(idx, { price: e.target.value })}
                inputMode="decimal"
                dir="ltr"
                placeholder={tp.customSizeSamePrice}
                aria-invalid={s.price.trim() && !MONEY.test(s.price.trim()) ? true : undefined}
                className={cell}
              />

              <button
                type="button"
                disabled={sizes.length <= 1}
                aria-label={tp.removeCustomSize}
                onClick={() => onChange(sizes.filter((_, i) => i !== idx))}
                className="grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-[#d1342f]/10 hover:text-[#b02a26] disabled:opacity-30 dark:hover:text-[#ff8f8a]"
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      {!sizesOk && <p className="mt-2 text-xs text-[#d1342f]">{tp.customSizeError}</p>}
    </div>
  );
}

function Fields({ row, onChange, images }: { row: Row; onChange: (r: Row) => void; images: AdminImage[] }) {
  const { t } = useI18n();
  const tp = t.admin.product;
  const set = (k: keyof Row) => (e: React.ChangeEvent<HTMLInputElement>) =>
    onChange({ ...row, [k]: k === "isActive" ? e.target.checked : e.target.value });
  const [open, setOpen] = useState(false);
  const bad = (ok: boolean) => (ok ? undefined : true);
  return (
    <>
      {/* English name + Arabic name, stacked in one column */}
      <div className="grid gap-1">
        <div className="flex items-center gap-1.5">
          <input aria-label={tp.variantName} placeholder="EN" value={row.name} onChange={set("name")} lang="en" dir="ltr" className={cell} />
          {row.isCustom && (
            <span className="shrink-0 rounded-full bg-blue/12 px-2 py-0.5 text-[10px] font-semibold text-blue dark:bg-pale/15 dark:text-pale">
              {tp.customizeBadge}
            </span>
          )}
        </div>
        <input aria-label={tp.variantNameAr} placeholder="عربي" value={row.nameAr} onChange={set("nameAr")} lang="ar" dir="rtl" className={cell} />
      </div>
      <input aria-label={tp.variantSku} value={row.sku} onChange={set("sku")} dir="ltr" className={cell} />
      <input aria-label={tp.variantPrice} value={row.price} onChange={set("price")} inputMode="decimal" dir="ltr" aria-invalid={bad(!row.price || MONEY.test(row.price))} className={cell} />
      <input
        aria-label={tp.variantSale}
        value={row.sale}
        onChange={set("sale")}
        inputMode="decimal"
        dir="ltr"
        aria-invalid={bad(!row.sale || (MONEY.test(row.sale) && MONEY.test(row.price) && toPiasters(row.sale) < toPiasters(row.price)))}
        className={cell}
      />
      <input aria-label={tp.variantStock} value={row.stock} onChange={set("stock")} inputMode="numeric" dir="ltr" aria-invalid={bad(/^\d{0,7}$/.test(row.stock))} className={cell} />
      {/* Colour: rainbow wheel for Customize, single color swatch picker for regular versions */}
      <div className="relative flex items-center justify-center">
        {row.isCustom ? (
          <span
            title={tp.customizeColorTip}
            aria-label={tp.customizeColorTip}
            className="grid size-8 place-items-center rounded-full border-2 border-canvas shadow-sm ring-1 ring-ink/15"
            style={{ background: CUSTOM_WHEEL_BG }}
          >
            <span className="size-3 rounded-full bg-canvas shadow-inner" />
          </span>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={row.color ? `${tp.variantColor}: ${row.color}` : tp.pickColor}
              title={row.color || tp.noColor}
              className={`size-8 rounded-full border-2 transition-transform hover:scale-110 ${row.color ? "border-ink/20" : "border-dashed border-ink/40"}`}
              style={row.color ? { backgroundColor: row.color } : undefined}
            >
              {!row.color && <span aria-hidden="true" className="text-xs text-muted">+</span>}
            </button>
            {open && (
              <div className="absolute top-10 z-20 w-48 rounded-xl border border-ink/12 bg-canvas p-3 shadow-xl dark:border-white/10">
                <div className="grid grid-cols-4 gap-2">
                  {PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={c}
                      aria-pressed={row.color === c}
                      onClick={() => {
                        onChange({ ...row, color: c });
                        setOpen(false);
                      }}
                      className={`size-8 rounded-full border border-ink/15 ${row.color === c ? "ring-2 ring-ink ring-offset-2 ring-offset-canvas" : ""}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <label className="mt-3 flex items-center gap-2 text-xs">
                  <input
                    type="color"
                    value={row.color || "#1b44ff"}
                    onChange={(e) => onChange({ ...row, color: e.target.value.toLowerCase() })}
                    className="h-8 w-10 cursor-pointer rounded border border-ink/20 bg-transparent"
                  />
                  {tp.pickColor}
                </label>
                {row.color && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange({ ...row, color: "" });
                      setOpen(false);
                    }}
                    className="ad-btn-ghost mt-2 h-7 px-2 text-xs"
                  >
                    {tp.clearColor}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <PhotoPick images={images} value={row.imageId} onChange={(imageId) => onChange({ ...row, imageId })} />
      <label className="flex items-center justify-center">
        <input type="checkbox" checked={row.isActive} onChange={set("isActive")} aria-label={tp.variantActive} className="size-4 accent-[var(--color-blue)]" />
      </label>
    </>
  );
}

function ExistingRow({ productId, variant, images }: { productId: string; variant: AdminVariant; images: AdminImage[] }) {
  const { t } = useI18n();
  const tp = t.admin.product;
  const [row, setRow] = useState<Row>(() => fromVariant(variant));
  const [showSizes, setShowSizes] = useState(false);
  const update = useUpdateVariant(productId);
  const remove = useDeleteVariant(productId);
  const dirty = JSON.stringify(row) !== JSON.stringify(fromVariant(variant));

  return (
    <li className={`px-5 py-2.5 transition-colors hover:bg-ink/[0.035] ${row.isCustom ? "bg-blue/[0.03] dark:bg-pale/[0.04]" : ""}`}>
      <div className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[1.4fr_1fr_0.8fr_0.8fr_0.6fr_3.5rem_3.5rem_3.5rem_9rem]">
        <Fields row={row} onChange={setRow} images={images} />
        <div className="col-span-2 flex justify-end gap-2 sm:col-span-1">
          <button
            type="button"
            disabled={!dirty || !valid(row) || update.isPending}
            onClick={() =>
              update.mutate({
                id: variant.id,
                v: {
                  name: row.name.trim(),
                  nameAr: row.nameAr.trim() || null,
                  sku: row.sku.trim(),
                  price: toPiasters(row.price),
                  salePrice: row.sale ? toPiasters(row.sale) : null,
                  stock: Number(row.stock),
                  isActive: row.isActive,
                  attributes: withAttributes(variant.attributes, row),
                },
              })
            }
            className="ad-btn ad-btn-sm"
          >
            {tp.saveVariant}
          </button>
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() => window.confirm(tp.removeVariantConfirm) && remove.mutate(variant.id)}
            className="ad-btn-ghost text-xs text-[#b02a26] hover:bg-[#d1342f]/8 hover:text-[#b02a26] dark:text-[#ff8f8a]"
          >
            {tp.removeVariant}
          </button>
        </div>
      </div>

      {row.isCustom && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setShowSizes((v) => !v)}
            aria-expanded={showSizes}
            className="inline-flex items-center gap-1.5 rounded-full border border-blue/25 bg-blue/[0.06] px-3 py-1 text-xs font-medium text-blue transition-colors hover:bg-blue/12 dark:border-pale/25 dark:bg-pale/10 dark:text-pale"
          >
            <SlidersHorizontal className="size-3" aria-hidden />
            <span>{fmt(tp.customSizesCount, { count: row.customSizes.length })}</span>
            <span dir="ltr" className="text-[11px] opacity-75">
              ({row.customSizes.map((s) => `${s.widthCm}×${s.heightCm}`).join(" · ")} cm)
            </span>
            <ChevronDown className={`size-3.5 transition-transform ${showSizes ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {showSizes && (
            <CustomSizesEditor
              sizes={row.customSizes}
              onChange={(customSizes) => setRow((prev) => ({ ...prev, customSizes }))}
            />
          )}
        </div>
      )}

      {(update.isError || remove.isError) && <p className="mt-1 text-xs text-[#d1342f]">{errorMessage(update.error ?? remove.error, t)}</p>}
    </li>
  );
}

function suggestCustomSku(defaultSku: string | null | undefined, variants: AdminVariant[]): string {
  const existing = new Set(variants.map((v) => v.sku.trim().toUpperCase()));
  const base = (defaultSku?.trim() || "ITEM").replace(/[^A-Za-z0-9-_]/g, "").slice(0, 48) || "ITEM";
  let candidate = `${base}-CUSTOM`;
  let n = 2;
  while (existing.has(candidate.toUpperCase())) {
    candidate = `${base}-CUSTOM-${n++}`;
  }
  return candidate;
}

export function VariantsEditor({
  productId,
  variants,
  images,
  defaultSku,
  defaultPrice,
}: {
  productId: string;
  variants: AdminVariant[];
  images: AdminImage[];
  defaultSku?: string | null;
  defaultPrice?: number;
}) {
  const { t } = useI18n();
  const tp = t.admin.product;
  const [draft, setDraft] = useState<Row>(EMPTY);
  const [customDraft, setCustomDraft] = useState<Row | null>(null);
  const add = useAddVariant(productId);
  const addCustom = useAddVariant(productId);

  const hasCustom = variants.some((v) => isCustomVariant(v.attributes));

  const openCustomDraft = () => {
    const fallbackPrice = variants[0]?.price ?? defaultPrice ?? 0;
    setCustomDraft({
      name: "Customize",
      nameAr: "تخصيص",
      sku: suggestCustomSku(defaultSku, variants),
      price: fallbackPrice > 0 ? toEgp(fallbackPrice) : "",
      sale: "",
      stock: "10",
      isActive: true,
      color: "",
      imageId: "",
      isCustom: true,
      customSizes: defaultSizeDrafts(),
    });
  };

  return (
    <TableCard
      title={tp.variants}
      count={variants.length}
      actions={
        hasCustom ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue/25 bg-blue/10 px-3 py-1 text-xs font-medium text-blue dark:border-pale/25 dark:bg-pale/12 dark:text-pale">
            <span aria-hidden className="size-3 rounded-full" style={{ background: CUSTOM_WHEEL_BG }} />
            {tp.customizeEnabled}
          </span>
        ) : (
          <button
            type="button"
            onClick={openCustomDraft}
            disabled={customDraft !== null}
            className="ad-btn ad-btn-sm border-blue/30 text-blue hover:bg-blue/8 disabled:opacity-50 dark:border-pale/30 dark:text-pale"
          >
            <span aria-hidden className="size-3.5 rounded-full" style={{ background: CUSTOM_WHEEL_BG }} />
            {tp.addCustomize}
          </button>
        )
      }
      toolbar={
        <div className="space-y-0.5 text-xs text-muted">
          <p>{tp.variantsHint}</p>
          <p>{tp.colorHint}</p>
          <p>{images.length ? tp.photoHint : tp.needPhotos}</p>
          <p>{tp.customizeHint}</p>
        </div>
      }
    >
      <div className="hidden grid-cols-[1.4fr_1fr_0.8fr_0.8fr_0.6fr_3.5rem_3.5rem_3.5rem_9rem] gap-2 border-b border-ink/10 px-5 py-2.5 text-xs text-muted sm:grid dark:border-white/8">
        <span>{tp.variantName}</span>
        <span>{tp.variantSku}</span>
        <span>{tp.variantPrice}</span>
        <span>{tp.variantSale}</span>
        <span>{tp.variantStock}</span>
        <span className="text-center">{tp.variantColor}</span>
        <span className="text-center">{tp.variantPhoto}</span>
        <span className="text-center">{tp.variantActive}</span>
        <span />
      </div>
      {variants.length === 0 && !customDraft && <p className="px-5 py-6 text-center text-sm text-muted">{tp.noVariants}</p>}
      <ul className="divide-y divide-ink/8 dark:divide-white/6">
        {variants.map((v) => (
          <ExistingRow
            key={`${v.id}-${v.price}-${v.stock}-${v.isActive}-${v.name}-${v.nameAr}-${v.sku}-${v.salePrice}-${JSON.stringify(v.attributes ?? null)}`}
            productId={productId}
            variant={v}
            images={images}
          />
        ))}
      </ul>

      {customDraft && (
        <form
          className="border-t border-blue/25 bg-blue/[0.04] px-5 py-4 dark:border-pale/20 dark:bg-pale/[0.05]"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid(customDraft)) return;
            addCustom.mutate(
              {
                name: customDraft.name.trim(),
                nameAr: customDraft.nameAr.trim() || null,
                sku: customDraft.sku.trim(),
                price: toPiasters(customDraft.price),
                salePrice: customDraft.sale ? toPiasters(customDraft.sale) : undefined,
                stock: Number(customDraft.stock),
                isActive: customDraft.isActive,
                attributes: withAttributes(null, customDraft) ?? undefined,
              },
              { onSuccess: () => setCustomDraft(null) },
            );
          }}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue dark:text-pale">
              <Sparkles className="size-3.5" aria-hidden />
              {tp.addCustomize}
            </span>
            <button type="button" onClick={() => setCustomDraft(null)} className="ad-btn-ghost h-7 px-2 text-xs">
              {tp.cancelCustomize}
            </button>
          </div>
          <div className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[1.4fr_1fr_0.8fr_0.8fr_0.6fr_3.5rem_3.5rem_3.5rem_9rem]">
            <Fields row={customDraft} onChange={setCustomDraft} images={images} />
            <button
              type="submit"
              disabled={!valid(customDraft) || addCustom.isPending}
              className="ad-btn-primary ad-btn-sm col-span-2 sm:col-span-1"
            >
              <Plus className="size-3.5" aria-hidden /> {tp.saveCustomize}
            </button>
          </div>
          <CustomSizesEditor
            sizes={customDraft.customSizes}
            onChange={(customSizes) => setCustomDraft((prev) => (prev ? { ...prev, customSizes } : prev))}
          />
          {addCustom.isError && <p className="mt-2 text-xs text-[#d1342f]">{errorMessage(addCustom.error, t)}</p>}
        </form>
      )}

      <form
        className="border-t border-ink/10 bg-canvas/40 px-5 py-4 dark:border-white/8"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid(draft)) return;
          add.mutate(
            {
              name: draft.name.trim(),
              nameAr: draft.nameAr.trim() || null,
              sku: draft.sku.trim(),
              price: toPiasters(draft.price),
              salePrice: draft.sale ? toPiasters(draft.sale) : undefined,
              stock: Number(draft.stock),
              isActive: draft.isActive,
              attributes: withAttributes(null, draft) ?? undefined,
            },
            { onSuccess: () => setDraft(EMPTY) },
          );
        }}
      >
        <div className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[1.4fr_1fr_0.8fr_0.8fr_0.6fr_3.5rem_3.5rem_3.5rem_9rem]">
          <Fields row={draft} onChange={setDraft} images={images} />
          <button
            type="submit"
            disabled={!valid(draft) || add.isPending}
            className="ad-btn-primary ad-btn-sm col-span-2 sm:col-span-1"
          >
            <Plus className="size-3.5" aria-hidden /> {tp.addVariant}
          </button>
        </div>
        {add.isError && <p className="mt-1 text-xs text-[#d1342f]">{errorMessage(add.error, t)}</p>}
      </form>
    </TableCard>
  );
}
