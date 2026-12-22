// Calls the guest-facing endpoints (QR menu, ordering, tracking, feedback, contact form). No sign-in needed.
import { ApiError, http } from "./api";

export type PublicMenu = {
  business: {
    name: string; category: string; description: string; phone: string | null; email: string | null; city: string | null;
    address: string | null; currency: string; open: boolean; lodging: boolean;
  };
  unit: { label: string; kind: "table" | "room" } | null;
  categories: { id: string; name: string; items: { id: string; name: string; description: string; price: number; image_url: string | null }[] }[];
  serviceTypes: string[];
};

export type Tracking = {
  kind: "order" | "request";
  reference: string; status: string; unitLabel: string; createdAt: string; updatedAt: string;
  businessName: string; currency: string; phone: string | null; total: number; title: string;
  items: { name: string; quantity: number; unitPrice: number }[];
};

type Placed = { ok: true; trackingToken: string; reference: string } | { ok: false; error: string };
type Done = { ok: true } | { ok: false; error: string };

async function orNull<T>(run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export const getMenu = ({ data }: { data: { token: string } }) => orNull(() => http.get<PublicMenu>(`/public/menu/${encodeURIComponent(data.token)}`));
export const getTracking = ({ data }: { data: { token: string } }) => orNull(() => http.get<Tracking>(`/public/track/${encodeURIComponent(data.token)}`));
export const placeOrder = ({ data }: { data: { token: string; items: { id: string; quantity: number }[]; customerName: string; note: string } }) =>
  http.post<Placed>("/public/orders", data);
export const requestService = ({ data }: { data: { token: string; serviceType: string; note: string } }) => http.post<Placed>("/public/requests", data);
export const sendFeedback = ({ data }: { data: { token: string; kind: "food" | "service" | "complaint"; rating: number; comment: string; name: string } }) =>
  http.post<Done>("/public/feedback", data);
export const sendContact = ({ data }: { data: { name: string; email: string; subject: string; message: string; trap: string } }) =>
  http.post<Done>("/public/contact", data);
