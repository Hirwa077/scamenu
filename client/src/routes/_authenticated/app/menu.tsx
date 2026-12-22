import { useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ImagePlus, Loader2, Pencil, Plus, Trash2, UtensilsCrossed } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, PageHeader } from "@/components/app/bits";
import { Confirm } from "@/components/app/confirm";
import { bool, FormDialog, num, str, type Field, type Values } from "@/components/app/form-dialog";
import { routeStates } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAction } from "@/hooks/use-action";
import { api, assetUrl } from "@/lib/api";
import { money, type MenuCategory, type MenuItem } from "@/lib/domain";
import { managerOnly } from "@/lib/guards";
import { menuQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/app/menu")({
  head: () => ({ meta: [{ title: "Menu — Scamenu" }] }),
  beforeLoad: managerOnly,
  loader: ({ context }) => context.queryClient.ensureQueryData(menuQuery(context.business.id)),
  ...routeStates,
  component: MenuPage,
});


function MenuPage() {
  const { business } = Route.useRouteContext();
  const { data } = useSuspenseQuery(menuQuery(business.id));
  const qc = useQueryClient();
  const act = useAction([["biz", business.id]]);
  const [editCat, setEditCat] = useState<MenuCategory | null>(null);
  const [editItem, setEditItem] = useState<MenuItem | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const target = useRef<string | null>(null);

  const itemFields: Field[] = [
    { name: "name", label: "Name", required: true },
    { name: "category", label: "Category", type: "select", required: true, options: data.categories.map((c) => ({ value: c.id, label: c.name })) },
    { name: "price", label: `Price (${business.currency})`, type: "number", required: true, min: 0, step: "0.01" },
    { name: "description", label: "Description", type: "textarea" },
    { name: "available", label: "Available to order", type: "switch" },
  ];
  const itemRow = (v: Values) => ({
    business_id: business.id, name: str(v, "name"), category_id: str(v, "category"), price: num(v, "price"),
    description: str(v, "description"), is_available: bool(v, "available"),
  });

  async function upload(file: File) {
    const id = target.current;
    if (!id) return;
    if (file.size > 5 * 1024 * 1024) return void toast.error("Photos must be smaller than 5 MB.");
    setUploading(id);
    const form = new FormData();
    form.append("photo", file);
    const { error } = await api.upload(`/menu-items/${id}/image`, form);
    if (error) {
      setUploading(null);
      return void toast.error(error.message);
    }
    await qc.invalidateQueries({ queryKey: ["biz", business.id] });
    toast.success("Photo added");
    setUploading(null);
  }

  return (
    <>
      <PageHeader title="Menu" description="What guests see when they scan a QR code. Changes show up straight away.">
        <FormDialog
          title="New category"
          fields={[{ name: "name", label: "Category name", required: true, placeholder: "Starters, Mains, Drinks…" }]}
          trigger={<Button variant="outline"><Plus /> Category</Button>}
          onSubmit={(v) => act(() => api.post(`/businesses/${business.id}/menu-categories`, { business_id: business.id, name: str(v, "name"), sort_order: data.categories.length + 1 }), "Category added")}
        />
        {data.categories.length > 0 ? (
          <FormDialog
            title="New item"
            fields={itemFields}
            initial={{ available: true, category: data.categories[0]?.id ?? "" }}
            trigger={<Button><Plus /> Item</Button>}
            onSubmit={(v) => act(() => api.post(`/businesses/${business.id}/menu-items`, itemRow(v)), "Item added")}
          />
        ) : null}
      </PageHeader>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Upload item photo"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void upload(f);
        }}
      />
      {data.categories.length === 0 ? (
        <EmptyState icon={UtensilsCrossed} title="Your menu is empty" text="Start with a category such as Starters or Drinks, then add items to it." />
      ) : (
        <div className="space-y-6">
          {data.categories.map((c) => {
            const items = data.items.filter((i) => i.category_id === c.id);
            return (
              <section key={c.id} className="rounded-xl border bg-card shadow-soft">
                <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
                  <h2 className="truncate text-lg font-semibold">{c.name} <span className="font-sans text-sm font-normal text-muted-foreground">({items.length})</span></h2>
                  <div className="flex shrink-0 gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Rename ${c.name}`} onClick={() => setEditCat(c)}><Pencil /></Button>
                    <Confirm
                      trigger={<Button variant="ghost" size="icon" aria-label={`Delete ${c.name}`} className="text-destructive"><Trash2 /></Button>}
                      title={`Delete ${c.name}?`}
                      text={items.length > 0 ? `This also deletes the ${items.length} item(s) in it.` : "This category is empty."}
                      action="Delete"
                      onConfirm={() => void act(() => api.delete(`/menu-categories/${c.id}`), "Category deleted")}
                    />
                  </div>
                </div>
                {items.length === 0 ? (
                  <p className="px-4 py-5 text-sm text-muted-foreground">No items in this category yet.</p>
                ) : (
                  <ul className="divide-y">
                    {items.map((i) => (
                      <li key={i.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 px-4 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
                        <button
                          className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted text-muted-foreground hover:bg-accent"
                          aria-label={`${i.image_url ? "Change" : "Add"} photo for ${i.name}`}
                          onClick={() => {
                            target.current = i.id;
                            fileRef.current?.click();
                          }}
                        >
                          {uploading === i.id ? <Loader2 className="size-5 animate-spin" /> : i.image_url ? <img src={assetUrl(i.image_url) ?? ""} alt="" loading="lazy" className="size-full object-cover" /> : <ImagePlus className="size-5" />}
                        </button>
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{i.name}</p>
                          {i.description ? <p className="line-clamp-2 text-sm text-muted-foreground">{i.description}</p> : null}
                          <p className="mt-0.5 text-sm font-semibold text-primary">{money(i.price, business.currency)}</p>
                        </div>
                        <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
                          <label className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Switch
                              checked={i.is_available}
                              aria-label={`${i.name} available`}
                              onCheckedChange={(ch) => void act(() => api.patch(`/menu-items/${i.id}`, { is_available: ch }))}
                            />
                            {i.is_available ? "Available" : "Hidden"}
                          </label>
                          <Button variant="ghost" size="icon" aria-label={`Edit ${i.name}`} onClick={() => setEditItem(i)}><Pencil /></Button>
                          <Confirm
                            trigger={<Button variant="ghost" size="icon" aria-label={`Delete ${i.name}`} className="text-destructive"><Trash2 /></Button>}
                            title={`Delete ${i.name}?`}
                            text="Past orders keep their record of this item."
                            action="Delete"
                            onConfirm={() => void act(() => api.delete(`/menu-items/${i.id}`), "Item deleted")}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
      <FormDialog
        key={`c-${editCat?.id ?? "none"}`}
        open={editCat !== null}
        onOpenChange={(o) => (o ? null : setEditCat(null))}
        title="Rename category"
        fields={[{ name: "name", label: "Category name", required: true }]}
        initial={{ name: editCat?.name ?? "" }}
        onSubmit={(v) => (editCat ? act(() => api.patch(`/menu-categories/${editCat.id}`, { name: str(v, "name") }), "Category saved") : Promise.resolve(false))}
      />
      <FormDialog
        key={`i-${editItem?.id ?? "none"}`}
        open={editItem !== null}
        onOpenChange={(o) => (o ? null : setEditItem(null))}
        title="Edit item"
        fields={itemFields}
        initial={editItem ? { name: editItem.name, category: editItem.category_id, price: String(editItem.price), description: editItem.description, available: editItem.is_available } : {}}
        onSubmit={(v) => (editItem ? act(() => api.patch(`/menu-items/${editItem.id}`, itemRow(v)), "Item saved") : Promise.resolve(false))}
      />
    </>
  );
}
