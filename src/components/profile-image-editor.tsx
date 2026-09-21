"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ImageUp, RotateCcw, RotateCw, Trash2, X } from "lucide-react";

import { ProfilePhoto } from "@/components/profile-photo";
import { Button } from "@/components/ui/button";
import { PROFILE_IMAGE_MAX_BYTES } from "@/lib/profile-image-policy";

type Props = {
  code: string;
  name: string;
  personId: number;
  personType: "staff" | "students";
};

type CropState = { offsetX: number; offsetY: number; rotation: number; zoom: number };
type EditorAction = "decoding" | "deleting" | "idle" | "saving";
const initialCrop: CropState = { offsetX: 0, offsetY: 0, rotation: 0, zoom: 1 };

function drawCrop(canvas: HTMLCanvasElement, image: HTMLImageElement, crop: CropState) {
  const rotated = document.createElement("canvas");
  const quarterTurn = crop.rotation % 180 !== 0;
  rotated.width = quarterTurn ? image.naturalHeight : image.naturalWidth;
  rotated.height = quarterTurn ? image.naturalWidth : image.naturalHeight;
  const context = rotated.getContext("2d");
  if (!context) return;
  context.translate(rotated.width / 2, rotated.height / 2);
  context.rotate((crop.rotation * Math.PI) / 180);
  context.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);

  const size = Math.min(rotated.width, rotated.height) / crop.zoom;
  const availableX = Math.max(0, rotated.width - size);
  const availableY = Math.max(0, rotated.height - size);
  const sourceX = availableX / 2 + (crop.offsetX / 200) * availableX;
  const sourceY = availableY / 2 + (crop.offsetY / 200) * availableY;
  const preview = canvas.getContext("2d");
  if (!preview) return;
  preview.clearRect(0, 0, canvas.width, canvas.height);
  preview.drawImage(rotated, sourceX, sourceY, size, size, 0, 0, canvas.width, canvas.height);
}

export function ProfileImageEditor({ code, name, personId, personType }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const [crop, setCrop] = useState(initialCrop);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [action, setAction] = useState<EditorAction>("idle");
  const [imageReady, setImageReady] = useState(false);
  const [revision, setRevision] = useState(0);
  const [selectedName, setSelectedName] = useState("");
  const [success, setSuccess] = useState("");
  const busy = action !== "idle";

  useEffect(() => {
    if (canvasRef.current && imageRef.current) drawCrop(canvasRef.current, imageRef.current, crop);
  }, [crop]);

  useEffect(() => () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
  }, []);

  function closeEditor() {
    setEditing(false);
    setError("");
    setSelectedName("");
    setImageReady(false);
    setCrop(initialCrop);
    imageRef.current = null;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
  }

  function chooseFile(file: File | undefined) {
    setError("");
    setSuccess("");
    if (!file) return;
    if (file.size > PROFILE_IMAGE_MAX_BYTES) {
      setError("ไฟล์รูปต้องมีขนาดไม่เกิน 5 MB");
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError("กรุณาเลือกไฟล์ JPG, PNG หรือ WebP");
      return;
    }
    setAction("decoding");
    setImageReady(false);
    setSelectedName("");
    imageRef.current = null;
    canvasRef.current?.getContext("2d")?.clearRect(0, 0, 480, 480);
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      imageRef.current = image;
      setCrop(initialCrop);
      setImageReady(true);
      setSelectedName(file.name);
      setAction("idle");
      if (canvasRef.current) drawCrop(canvasRef.current, image, initialCrop);
    };
    image.onerror = () => {
      imageRef.current = null;
      setAction("idle");
      setImageReady(false);
      setSelectedName("");
      setError("ไม่สามารถเปิดดูรูปนี้ได้ กรุณาเลือกรูปอื่น");
    };
    image.src = objectUrlRef.current;
  }

  async function saveImage() {
    const canvas = canvasRef.current;
    if (!canvas || !imageRef.current) return;
    setAction("saving");
    setError("");
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
      if (!blob) throw new Error("ไม่สามารถเตรียมรูปสำหรับบันทึกได้");
      const formData = new FormData();
      formData.append("image", blob, selectedName || "profile.jpg");
      const response = await fetch(`/api/profile-images/${personType}/${personId}`, { body: formData, method: "POST" });
      const result = await response.json().catch(() => null) as { message?: string; ok?: boolean } | null;
      if (!response.ok) throw new Error(result?.message || "บันทึกรูปไม่สำเร็จ กรุณาลองใหม่");
      setRevision(Date.now());
      closeEditor();
      setSuccess("บันทึกรูปใหม่เรียบร้อยแล้ว");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "บันทึกรูปไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setAction("idle");
    }
  }

  async function removeImage() {
    if (!window.confirm("ลบรูปนี้และกลับไปใช้ภาพเริ่มต้นใช่ไหม?")) return;
    setAction("deleting");
    setError("");
    try {
      const response = await fetch(`/api/profile-images/${personType}/${personId}`, { method: "DELETE" });
      const result = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(result?.message || "ลบรูปไม่สำเร็จ กรุณาลองใหม่");
      setRevision(Date.now());
      closeEditor();
      setSuccess("ลบรูปเรียบร้อยแล้ว ระบบกำลังใช้ภาพเริ่มต้น");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ลบรูปไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setAction("idle");
    }
  }

  return (
    <div className="w-full max-w-64 shrink-0">
      <div className="flex flex-col items-center gap-3">
        <ProfilePhoto code={code} fit="contain" name={name} personType={personType} priority revision={revision} size="lg" />
        {!editing ? (
          <Button className="w-full" onClick={() => { setSuccess(""); setEditing(true); }} type="button" variant="outline">
            <ImageUp aria-hidden="true" /> เปลี่ยนรูป
          </Button>
        ) : null}
      </div>

      {success ? (
        <p aria-live="polite" className="mt-3 flex items-start gap-2 text-sm font-medium text-emerald-800" role="status">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          {success}
        </p>
      ) : null}

      {editing ? (
        <section aria-label="จัดรูปโปรไฟล์" className="mt-4 space-y-4 rounded-xl border bg-muted/40 p-4 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-medium">จัดรูปให้พอดีกรอบ</h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">เลือกรูป แล้วเลื่อนหรือซูมให้ใบหน้าอยู่กลางกรอบ</p>
            </div>
            <Button aria-label="ปิดการแก้ไขรูป" disabled={busy} onClick={closeEditor} size="icon" type="button" variant="ghost">
              <X aria-hidden="true" />
            </Button>
          </div>

          <label className="block min-h-11 cursor-pointer rounded-lg border border-dashed border-input bg-background px-3 py-3 text-center text-sm font-medium hover:bg-accent focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 has-disabled:cursor-not-allowed has-disabled:opacity-60">
            <input accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(event) => { chooseFile(event.target.files?.[0]); event.currentTarget.value = ""; }} type="file" />
            <span className="block truncate">{action === "decoding" ? "กำลังอ่านรูป…" : selectedName || "เลือกรูปจากเครื่อง"}</span>
            <span className="mt-0.5 block text-xs font-normal text-muted-foreground">JPG, PNG หรือ WebP ไม่เกิน 5 MB</span>
          </label>

          <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-background">
            <canvas aria-label="ตัวอย่างรูปหลังครอป" className={`h-full w-full object-cover ${imageReady ? "block" : "invisible"}`} height={480} ref={canvasRef} width={480} />
            {!imageReady ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-5 text-center text-sm text-muted-foreground">
                <ImageUp aria-hidden="true" className="h-8 w-8" />
                {action === "decoding" ? "กำลังเตรียมตัวอย่างรูป" : "เลือกรูปเพื่อดูตัวอย่างแบบสี่เหลี่ยมจัตุรัส"}
              </div>
            ) : null}
          </div>

          {imageReady ? (
            <div className="space-y-3">
              <RangeControl disabled={busy} label="ซูม" max={3} min={1} onChange={(zoom) => setCrop((value) => ({ ...value, zoom }))} step={0.05} value={crop.zoom} />
              <RangeControl disabled={busy} label="เลื่อนซ้าย–ขวา" max={100} min={-100} onChange={(offsetX) => setCrop((value) => ({ ...value, offsetX }))} step={1} value={crop.offsetX} />
              <RangeControl disabled={busy} label="เลื่อนขึ้น–ลง" max={100} min={-100} onChange={(offsetY) => setCrop((value) => ({ ...value, offsetY }))} step={1} value={crop.offsetY} />
              <div className="grid grid-cols-2 gap-2">
                <Button disabled={busy} onClick={() => setCrop((value) => ({ ...value, rotation: (value.rotation + 90) % 360 }))} type="button" variant="outline">
                  <RotateCw aria-hidden="true" /> หมุนรูป
                </Button>
                <Button disabled={busy} onClick={() => setCrop(initialCrop)} type="button" variant="outline">
                  <RotateCcw aria-hidden="true" /> เริ่มใหม่
                </Button>
              </div>
            </div>
          ) : null}

          {error ? <p className="text-sm font-medium text-destructive" role="alert">{error}</p> : null}
          <div className="grid gap-2">
            <Button disabled={busy || !imageReady} onClick={saveImage} type="button">
              {action === "saving" ? "กำลังบันทึกรูป…" : "บันทึกรูป"}
            </Button>
            <Button className="text-destructive hover:text-destructive" disabled={busy} onClick={removeImage} type="button" variant="ghost">
              <Trash2 aria-hidden="true" /> {action === "deleting" ? "กำลังลบรูป…" : "ลบรูปปัจจุบัน"}
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function RangeControl(props: { disabled: boolean; label: string; max: number; min: number; onChange: (value: number) => void; step: number; value: number }) {
  return (
    <label className="grid gap-1 text-xs font-medium">
      {props.label}
      <input className="h-8 w-full accent-primary disabled:cursor-not-allowed disabled:opacity-60" disabled={props.disabled} max={props.max} min={props.min} onChange={(event) => props.onChange(Number(event.target.value))} step={props.step} type="range" value={props.value} />
    </label>
  );
}
