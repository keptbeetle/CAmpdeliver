"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button } from "@acme/ui/button";

import { useTRPC } from "~/trpc/react";
import { AdminLoading, AdminMapLoading } from "../_components/AdminLoading";

const LandmarkMap = dynamic(() => import("./_components/LandmarkMap"), {
  ssr: false,
  loading: AdminMapLoading,
});

export default function AdminLandmarksPage() {
  const router = useRouter();
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const { data: profile, isLoading: isProfileLoading } = useQuery(
    trpc.auth.getMyProfile.queryOptions(),
  );
  const { data: landmarks, isLoading: isListLoading } = useQuery(
    trpc.landmark.listAll.queryOptions(),
  );

  const [selectedLandmarkId, setSelectedLandmarkId] = useState<string | null>(
    null,
  );

  const [formData, setFormData] = useState({
    name: "",
    latitude: 30.0,
    longitude: 70.0,
    radius: 150,
    isActive: true,
  });

  const createLandmark = useMutation(
    trpc.landmark.create.mutationOptions({
      onSuccess: () => {
        alert("Landmark created successfully!");
        setFormData({
          name: "",
          latitude: 30.0,
          longitude: 70.0,
          radius: 150,
          isActive: true,
        });
        void queryClient.invalidateQueries({
          queryKey: trpc.landmark.listAll.queryKey(),
        });
      },
      onError: (e) => {
        console.error("Create Landmark Error:", e);
        alert(`Failed to create landmark: ${e.message}`);
      },
    }),
  );

  const updateLandmark = useMutation(
    trpc.landmark.update.mutationOptions({
      onSuccess: () => {
        alert("Landmark updated successfully!");
        void queryClient.invalidateQueries({
          queryKey: trpc.landmark.listAll.queryKey(),
        });
      },
      onError: (e) => {
        console.error("Update Landmark Error:", e);
        alert(`Failed to update landmark: ${e.message}`);
      },
    }),
  );

  const deleteLandmark = useMutation(
    trpc.landmark.delete.mutationOptions({
      onSuccess: () => {
        alert("Landmark deleted successfully!");
        setSelectedLandmarkId(null);
        void queryClient.invalidateQueries({
          queryKey: trpc.landmark.listAll.queryKey(),
        });
      },
      onError: (e) => {
        console.error("Delete Landmark Error:", e);
        alert(`Failed to delete landmark: ${e.message}`);
      },
    }),
  );

  if (isProfileLoading || (profile?.role === "ADMIN" && isListLoading)) {
    return <AdminLoading label="Loading landmarks" />;
  }
  if (profile?.role !== "ADMIN")
    return <div className="text-foreground p-12">Access Denied</div>;

  const handleSaveLandmark = () => {
    if (!formData.name.trim()) {
      alert("Please enter a name for the landmark.");
      return;
    }
    if (selectedLandmarkId) {
      updateLandmark.mutate({ id: selectedLandmarkId, ...formData });
    } else {
      createLandmark.mutate(formData);
    }
  };

  return (
    <div className="flex flex-col gap-4 px-4 py-5 sm:px-6">
      <header className="bg-accent flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5 sm:p-6">
        <h1 className="text-2xl font-bold tracking-tight">
          Landmark management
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
          <h2 className="mb-4 text-lg font-semibold">
            Landmarks (Hostels, Academic Blocks)
          </h2>

          <Button
            onClick={() => {
              setSelectedLandmarkId(null);
              setFormData({
                name: "",
                latitude: 30.0,
                longitude: 70.0,
                radius: 150,
                isActive: true,
              });
            }}
            className="mb-4 w-full"
          >
            + Add New Landmark
          </Button>

          <div className="space-y-2">
            {landmarks?.map((l) => (
              <button
                type="button"
                key={l.id}
                aria-pressed={selectedLandmarkId === l.id}
                className={`w-full cursor-pointer rounded-xl border p-3 text-left motion-safe:transition-colors ${selectedLandmarkId === l.id ? "border-primary bg-accent" : "border-border hover:bg-muted"}`}
                onClick={() => {
                  setSelectedLandmarkId(l.id);
                  setFormData({
                    name: l.name,
                    latitude: l.latitude,
                    longitude: l.longitude,
                    radius: l.radius,
                    isActive: l.isActive,
                  });
                }}
              >
                <span className="block font-semibold">{l.name}</span>
                <span className="text-muted-foreground block text-xs">
                  {l.isActive ? "Active" : "Inactive"}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Main Content */}
        <div className="flex min-w-0 flex-col gap-4">
          <div className="border-border bg-card rounded-2xl border p-4 sm:p-5">
            <h2 className="mb-4 text-lg font-semibold">
              {selectedLandmarkId ? "Edit Landmark" : "New Landmark"}
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-muted-foreground text-sm">
                  Name (e.g. Hostel 3)
                </label>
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
                      radius: parseInt(e.target.value) || 150,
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
              <LandmarkMap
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
              {selectedLandmarkId ? (
                <Button
                  onClick={() => {
                    if (
                      confirm("Are you sure you want to delete this landmark?")
                    ) {
                      deleteLandmark.mutate(selectedLandmarkId);
                    }
                  }}
                  variant="destructive"
                  disabled={deleteLandmark.isPending}
                >
                  {deleteLandmark.isPending ? "Deleting..." : "Delete Landmark"}
                </Button>
              ) : (
                <div />
              )}

              <Button
                onClick={handleSaveLandmark}
                disabled={createLandmark.isPending || updateLandmark.isPending}
                className="bg-primary hover:bg-primary/90"
              >
                {createLandmark.isPending || updateLandmark.isPending
                  ? "Saving..."
                  : selectedLandmarkId
                    ? "Update Landmark"
                    : "Create Landmark"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
