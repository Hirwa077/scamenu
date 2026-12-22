import { useQuery } from "@tanstack/react-query";

/** Renders a QR code for a link. The image is produced in the browser. */
export function useQr(url: string, size = 512) {
  return useQuery({
    queryKey: ["qr", url, size],
    queryFn: async () => {
      const QR = await import("qrcode");
      return QR.toDataURL(url, { width: size, margin: 2, errorCorrectionLevel: "M", color: { dark: "#16352a", light: "#ffffff" } });
    },
    staleTime: Infinity,
  });
}

export function QrImage({ url, className }: { url: string; className?: string }) {
  const { data } = useQr(url);
  return data ? <img src={data} alt={`QR code for ${url}`} className={className} /> : <div className={`animate-pulse rounded-lg bg-muted ${className ?? ""}`} />;
}

export function menuUrl(token: string): string {
  return `${window.location.origin}/m/${token}`;
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
