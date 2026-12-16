"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button } from "@acme/ui/button";

import type { Diet } from "~/app/_components/canteen/Diet";
import { FoodLabel, FoodSelect } from "~/app/_components/canteen/Diet";
import { useTRPC } from "~/trpc/react";
import { AdminLoading, AdminMapLoading } from "../_components/AdminLoading";

const CanteenMap = dynamic(() => import("./_components/CanteenMap"), {
  ssr: false,
  loading: AdminMapLoading,
});

export default function AdminCanteensPage() {
  const router = useRouter();
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const { data: profile, isLoading: isProfileLoading } = useQuery(
    trpc.auth.getMyProfile.queryOptions(),
  );
  const { data: canteens, isLoading: isListLoading } = useQuery(
    trpc.canteen.listAll.queryOptions(),
  );

  const [selectedCanteenId, setSelectedCanteenId] = useState<string | null>(
    null,
  );

  const [formData, setFormData] = useState({
    name: "",
    latitude: 30.0,
    longitude: 70.0,
    radius: 50,
    isActive: true,
  });

  const { data: menuItems } = useQuery({
    ...trpc.menu.listByCanteen.queryOptions({
      canteenId: selectedCanteenId ?? "",
    }),
    enabled: !!selectedCanteenId,
  });

  const [newMenuName, setNewMenuName] = useState("");
  const [newMenuPrice, setNewMenuPrice] = useState("");

  const createCanteen = useMutation(
    trpc.canteen.create.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.canteen.listAll.queryKey(),
        }),
    }),
  );

  const updateCanteen = useMutation(
    trpc.canteen.update.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.canteen.listAll.queryKey(),
        }),
    }),
  );

  const deleteCanteen = useMutation(
    trpc.canteen.delete.mutationOptions({
      onSuccess: () => {
        setSelectedCanteenId(null);
        void queryClient.invalidateQueries({
          queryKey: trpc.canteen.listAll.queryKey(),
        });
      },
    }),
  );

  function refreshMenu() {
    return Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.menu.listByCanteen.queryKey(),
      }),
      queryClient.invalidateQueries({
        queryKey: trpc.canteen.listActiveWithMenu.queryKey(),
      }),
    ]);
  }
  const createMenu = useMutation(
    trpc.menu.create.mutationOptions({ onSuccess: refreshMenu }),
  );
  const updateMenu = useMutation(
    trpc.menu.update.mutationOptions({ onSuccess: refreshMenu }),
  );
  const [newDiet, setNewDiet] = useState<Diet | null>(null);
  function resetMenu() {
    setNewMenuName("");
    setNewMenuPrice("");
    setNewDiet(null);
    createMenu.reset();
    updateMenu.reset();
  }
  const price = Math.round(Number(newMenuPrice) * 100);
  const canAdd =
    !!newMenuName.trim() &&
    !!newDiet &&
    Number.isSafeInteger(price) &&
    price > 0 &&
    !createMenu.isPending;
  if (isProfileLoading || (profile?.role === "ADMIN" && isListLoading)) {
    return <AdminLoading label="Loading canteens" />;
  }
  if (profile?.role !== "ADMIN")
    return <div className="text-foreground p-12">Access Denied</div>;

  const handleSaveCanteen = () => {
    if (selectedCanteenId) {
      updateCanteen.mutate({ id: selectedCanteenId, ...formData });
    } else {
      createCanteen.mutate(formData);
    }
  };

  const handleAddMenu = () => {
    if (!selectedCanteenId || !canAdd) return;
    createMenu.mutate(
      {
        canteenId: selectedCanteenId,
        name: newMenuName.trim(),
        price,
        diet: newDiet,
        isAvailable: true,
      },
      { onSuccess: resetMenu },
    );
  };

  return (
    <div className="flex flex-col gap-4 px-4 py-5 sm:px-6">
      <header className="bg-accent flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5 sm:p-6">
        <h1 className="text-2xl font-bold tracking-tight">
          Canteen management
        </h1>
        <Button
          onClick={() => router.push("/")}
          variant="outline"
          className="text-foreground"
        >
          Back to Dashboard
        </Button>
      </header>

      <div className="grid items-start gap-4 md:grid-cols-[minmax(14rem,1fr)_minmax(0,2fr)]">
        {/* Sidebar */}
        <div className="border-border bg-card rounded-2xl border p-4 sm:p-5">
          <h2 className="mb-4 text-lg font-semibold">Canteens</h2>

          <Button
            onClick={() => {
              resetMenu();
              setSelectedCanteenId(null);
              setFormData({
                name: "",
                latitude: 30.0,
                longitude: 70.0,
                radius: 50,
                isActive: true,
              });
            }}
            className="mb-4 w-full"
          >
            + Add New Canteen
          </Button>

          <div className="space-y-2">
            {canteens?.map((c) => (
              <button
                type="button"
                key={c.id}
                aria-pressed={selectedCanteenId === c.id}
                className={`w-full cursor-pointer rounded-xl border p-3 text-left motion-safe:transition-colors ${selectedCanteenId === c.id ? "border-primary bg-accent" : "border-border hover:bg-muted"}`}
                onClick={() => {
                  if (c.id !== selectedCanteenId) resetMenu();
                  setSelectedCanteenId(c.id);
                  setFormData({
                    name: c.name,
                    latitude: c.latitude,
                    longitude: c.longitude,
                    radius: c.radius,
                    isActive: c.isActive,
                  });
                }}
              >
                <span className="block font-semibold">{c.name}</span>
                <span className="text-muted-foreground block text-xs">
                  {c.isActive ? "Active" : "Inactive"}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Main Content */}
        <div className="flex min-w-0 flex-col gap-4">
          <div className="border-border bg-card rounded-2xl border p-4 sm:p-5">
            <h2 className="mb-4 text-lg font-semibold">
              {selectedCanteenId ? "Edit Canteen" : "New Canteen"}
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-muted-foreground text-sm">Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, name: e.target.value }))
                  }
                  className="border-input bg-background text-foreground focus-visible:outline-ring w-full rounded-md border p-2 focus-visible:outline-2"
                />
              </div>
              <div className="space-y-2">
                <label className="text-muted-foreground text-sm">
                  Radius (meters)
                </label>
                <input
                  type="number"
                  value={formData.radius}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      radius: parseInt(e.target.value) || 50,
                    }))
                  }
                  className="border-input bg-background text-foreground focus-visible:outline-ring w-full rounded-md border p-2 focus-visible:outline-2"
                />
              </div>
              <div className="col-span-2 flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formData.isActive}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      isActive: e.target.checked,
                    }))
                  }
                  className="accent-primary h-4 w-4"
                />
                <label className="text-muted-foreground text-sm">
                  Is Active
                </label>
              </div>
              <div className="space-y-2">
                <label className="text-muted-foreground text-sm">
                  Latitude (Click map to change)
                </label>
                <input
                  type="text"
                  readOnly
                  value={formData.latitude}
                  className="border-border bg-muted text-foreground w-full rounded-md border p-2 text-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="text-muted-foreground text-sm">
                  Longitude (Click map to change)
                </label>
                <input
                  type="text"
                  readOnly
                  value={formData.longitude}
                  className="border-border bg-muted text-foreground w-full rounded-md border p-2 text-sm"
                />
              </div>
            </div>

            <div className="relative isolate mt-4 h-64 w-full overflow-hidden rounded-xl">
              <CanteenMap
                latitude={formData.latitude}
                longitude={formData.longitude}
                radius={formData.radius}
                onLocationChange={(lat, lng) =>
                  setFormData((prev) => ({
                    ...prev,
                    latitude: lat,
                    longitude: lng,
                  }))
                }
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              {selectedCanteenId ? (
                <Button
                  onClick={() => {
                    if (
                      confirm(
                        "Are you sure you want to delete this canteen? This will remove all associated menu items.",
                      )
                    ) {
                      deleteCanteen.mutate({ id: selectedCanteenId });
                    }
                  }}
                  variant="destructive"
                >
                  Delete Canteen
                </Button>
              ) : (
                <div />
              )}
              <Button
                onClick={handleSaveCanteen}
                className="bg-primary hover:bg-primary/90"
              >
                {selectedCanteenId ? "Save Changes" : "Create Canteen"}
              </Button>
            </div>
          </div>

          {selectedCanteenId && (
            <div className="border-border bg-card rounded-2xl border p-4 sm:p-5">
              <h2 className="mb-4 text-lg font-semibold">Menu Items</h2>

              <div className="mb-4 flex flex-wrap gap-2">
                <input
                  type="text"
                  placeholder="Item Name"
                  disabled={createMenu.isPending}
                  value={newMenuName}
                  onChange={(e) => setNewMenuName(e.target.value)}
                  className="border-input bg-background text-foreground focus-visible:outline-ring min-w-0 flex-1 rounded-md border p-2 focus-visible:outline-2"
                />
                <input
                  type="number"
                  placeholder="Price (₹)"
                  disabled={createMenu.isPending}
                  value={newMenuPrice}
                  onChange={(e) => setNewMenuPrice(e.target.value)}
                  className="border-input bg-background text-foreground focus-visible:outline-ring w-24 rounded-md border p-2 focus-visible:outline-2"
                />
                <FoodSelect
                  label="New dish type"
                  value={newDiet}
                  onChange={setNewDiet}
                  disabled={createMenu.isPending}
                />
                <Button
                  disabled={!canAdd}
                  onClick={handleAddMenu}
                  className="bg-primary hover:bg-primary/90"
                >
                  Add
                </Button>
              </div>

              <div className="space-y-2">
                {(createMenu.isError || updateMenu.isError) && (
                  <p role="alert">
                    Couldn’t save this dish. Check its details and try again.
                  </p>
                )}
                {menuItems?.map((item) => (
                  <div
                    key={item.id}
                    className="border-border bg-card flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                  >
                    <div>
                      <div className="font-semibold">{item.name}</div>
                      <FoodLabel diet={item.diet} />
                      <div className="text-muted-foreground text-sm">
                        ₹{(item.price / 100).toFixed(2)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <FoodSelect
                        label={"Dish type for " + item.name}
                        value={item.diet}
                        disabled={updateMenu.isPending}
                        onChange={(diet) =>
                          updateMenu.mutate({ id: item.id, diet })
                        }
                      />
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          disabled={updateMenu.isPending}
                          checked={item.isAvailable}
                          onChange={(e) =>
                            updateMenu.mutate({
                              id: item.id,
                              isAvailable: e.target.checked,
                            })
                          }
                        />
                        Available
                      </label>
                    </div>
                  </div>
                ))}
                {menuItems?.length === 0 && (
                  <div className="text-muted-foreground">
                    No items added yet.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
