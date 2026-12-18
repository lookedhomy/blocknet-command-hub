export async function downloadShareCard(title: string, lines: string[], filename: string): Promise<boolean> {
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 900;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  ctx.fillStyle = "#070908";
  ctx.fillRect(0, 0, 1600, 900);
  ctx.strokeStyle = "#aaff00";
  ctx.lineWidth = 8;
  ctx.strokeRect(36, 36, 1528, 828);
  ctx.fillStyle = "#aaff00";
  ctx.font = "600 40px monospace";
  ctx.fillText(title.replace(/[<>]/g, "").slice(0, 48), 88, 160);
  lines.slice(0, 6).forEach((line, index) => {
    ctx.fillStyle = index === 0 ? "#aaff00" : "#f4f7f1";
    ctx.font = index === 0 ? "700 84px monospace" : "500 36px monospace";
    ctx.fillText(line.replace(/[<>]/g, "").slice(0, 64), 88, 300 + index * 90);
  });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  return true;
}
