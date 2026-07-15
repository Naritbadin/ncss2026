"use client";

import { Download } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

type StudentCardDownloadButtonProps = {
  birthDate: string;
  bloodType: string;
  citizenId: string;
  classroom: string;
  englishName: string;
  fullname: string;
  issueDate: string;
  photoSrc: string;
  schoolNameEn: string;
  schoolNameTh: string;
  studentCode: string;
  studentNumber: string;
};

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

async function loadOptionalImage(src: string) {
  try {
    return await loadImage(src);
  } catch {
    return null;
  }
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function drawBarcode(ctx: CanvasRenderingContext2D, value: string, x: number, y: number) {
  const chars = value.padEnd(12, "0").slice(0, 18).split("");
  let cursor = x;
  ctx.fillStyle = "#241514";
  for (const [index, char] of chars.entries()) {
    const width = (char.charCodeAt(0) + index) % 3 === 0 ? 5 : 2;
    const height = (char.charCodeAt(0) + index) % 4 === 0 ? 96 : 78;
    ctx.fillRect(cursor, y + (96 - height), width, height);
    cursor += width + 6;
  }
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, font: string) {
  let size = Number(/(\d+)px/.exec(font)?.[1] ?? 24);
  const suffix = font.replace(`${size}px`, "");
  while (size > 14) {
    ctx.font = `${size}px${suffix}`;
    if (ctx.measureText(text).width <= maxWidth) return;
    size -= 1;
  }
}

export function StudentCardDownloadButton(props: StudentCardDownloadButtonProps) {
  const [isSaving, setIsSaving] = useState(false);

  async function saveCard() {
    setIsSaving(true);
    try {
      await document.fonts.ready.catch(() => undefined);
      const [background, logo, photo] = await Promise.all([
        loadImage("/bg-login.jpg"),
        loadImage("/ncss-logo.png"),
        loadOptionalImage(props.photoSrc),
      ]);
      const cardWidth = 1200;
      const cardHeight = 760;
      const exportScale = 3;
      const canvas = document.createElement("canvas");
      canvas.width = cardWidth * exportScale;
      canvas.height = cardHeight * exportScale;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.scale(exportScale, exportScale);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      drawRoundRect(ctx, 0, 0, cardWidth, cardHeight, 42);
      ctx.clip();
      ctx.fillStyle = "#fff7ec";
      ctx.fillRect(0, 0, cardWidth, cardHeight);
      ctx.globalAlpha = 0.16;
      ctx.drawImage(background, 0, 0, cardWidth, cardHeight);
      ctx.globalAlpha = 1;

      const topGradient = ctx.createLinearGradient(0, 0, cardWidth, 0);
      topGradient.addColorStop(0, "#f26a12");
      topGradient.addColorStop(0.62, "#f09342");
      topGradient.addColorStop(1, "#c44d8c");
      ctx.fillStyle = topGradient;
      ctx.fillRect(0, 0, canvas.width, 190);

      ctx.fillStyle = "#ff7a14";
      ctx.beginPath();
      ctx.moveTo(0, 584);
      ctx.bezierCurveTo(220, 636, 430, 620, 620, 566);
      ctx.bezierCurveTo(820, 510, 1000, 516, 1200, 456);
      ctx.lineTo(1200, 760);
      ctx.lineTo(0, 760);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(255,255,255,0.78)";
      drawRoundRect(ctx, 356, 190, 780, 434, 28);
      ctx.fill();

      ctx.drawImage(logo, 88, 26, 140, 140);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 44px Kanit, sans-serif";
      fitText(ctx, props.schoolNameTh, 540, "700 44px Kanit, sans-serif");
      ctx.fillText(props.schoolNameTh, 250, 74);
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.fillRect(250, 104, 532, 2);
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = "600 24px Kanit, sans-serif";
      fitText(ctx, props.schoolNameEn, 540, "600 24px Kanit, sans-serif");
      ctx.fillText(props.schoolNameEn, 250, 134);

      drawRoundRect(ctx, 52, 230, 278, 340, 18);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.save();
      drawRoundRect(ctx, 62, 240, 258, 320, 12);
      ctx.clip();
      if (photo) {
        ctx.drawImage(photo, 62, 240, 258, 320);
      } else {
        ctx.fillStyle = "#f1f3f4";
        ctx.fillRect(62, 240, 258, 320);
        ctx.fillStyle = "#61666b";
        ctx.font = "600 26px Kanit, sans-serif";
        ctx.fillText("ไม่มีรูปภาพ", 132, 404);
      }
      ctx.restore();

      ctx.fillStyle = "#5e0006";
      ctx.font = "600 19px Kanit, sans-serif";
      ctx.fillText("เลขประจำตัวนักเรียน", 74, 636);
      ctx.font = "700 28px Kanit, sans-serif";
      ctx.fillText(props.studentCode, 120, 680);

      ctx.fillStyle = "#241514";
      ctx.font = "600 23px Kanit, sans-serif";
      ctx.fillText("ชื่อ - สกุล :", 380, 242);
      fitText(ctx, props.fullname, 610, "600 28px Kanit, sans-serif");
      ctx.fillText(props.fullname, 510, 242);
      ctx.font = "400 18px Kanit, sans-serif";
      ctx.fillText(`Name / Last Name  ${props.englishName}`, 380, 276);
      ctx.font = "600 22px Kanit, sans-serif";
      ctx.fillText(`เลขประจำตัวประชาชน :  ${props.citizenId}`, 380, 340);
      ctx.font = "400 17px Kanit, sans-serif";
      ctx.fillText("ID Card Number", 380, 372);
      ctx.font = "600 22px Kanit, sans-serif";
      ctx.fillText(`ระดับชั้น : ${props.classroom}`, 380, 426);
      ctx.font = "400 17px Kanit, sans-serif";
      ctx.fillText("Class Level", 380, 458);
      ctx.font = "600 22px Kanit, sans-serif";
      ctx.fillText(`วันออกบัตร : ${props.issueDate}`, 380, 518);
      ctx.fillText(`วันเดือนปีเกิด : ${props.birthDate}`, 680, 518);
      ctx.font = "400 17px Kanit, sans-serif";
      ctx.fillText("Date of Issue", 380, 550);
      ctx.fillText("Date of Birth", 680, 550);
      ctx.font = "600 20px Kanit, sans-serif";
      ctx.fillText(`เลขที่ ${props.studentNumber}`, 1000, 626);
      ctx.fillText(`หมู่เลือด ${props.bloodType}`, 1000, 660);

      ctx.fillStyle = "#ffffff";
      drawRoundRect(ctx, 498, 586, 400, 138, 6);
      ctx.fill();
      drawBarcode(ctx, props.studentCode, 548, 606);

      const link = document.createElement("a");
      link.download = `student-card-${props.studentCode}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Button onClick={saveCard} type="button">
      <Download className="h-4 w-4" aria-hidden="true" />
      {isSaving ? "กำลังบันทึก" : "บันทึกบัตร"}
    </Button>
  );
}
