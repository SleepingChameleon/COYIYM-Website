const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

export interface GalleryPhoto {
  id: number;
  eventId: number;
  imageUrl: string;
  caption: string | null;
  createdAt: string;
  eventTitle: string;
  eventSlug: string;
  eventDate: string;
}

export interface GalleryResponse {
  data: GalleryPhoto[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export async function getGalleryPhotos(
  page = 1,
  limit = 12,
): Promise<GalleryResponse> {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });

  const response = await fetch(
    `${API_URL}/event-photos/gallery?${params.toString()}`,
    {
      cache: "no-store",
    },
  );

  if (!response.ok) {
    throw new Error(`Failed to fetch gallery photos: ${response.status}`);
  }

  return response.json() as Promise<GalleryResponse>;
}

export interface DistrictSchedule {
  eventId: number;
  title: string;
  startsAt: string | null;
  endsAt: string | null;
  venue: string | null;
  description: string | null;
}

export async function getDistrictSchedules(
  districtId: number,
): Promise<DistrictSchedule[] | null> {
  const response = await fetch(`${API_URL}/districts/${districtId}/schedules`, {
    cache: "no-store",
  });

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch district schedules: ${response.status}`);
  }

  return response.json() as Promise<DistrictSchedule[]>;
}
