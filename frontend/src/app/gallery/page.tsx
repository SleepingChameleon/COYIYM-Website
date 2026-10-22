
import { Suspense } from "react";
import { getGalleryPhotos } from "@/lib/api";
import GalleryImage from "@/components/GalleryImage";

type GalleryPageProps = {
  searchParams: Promise<{
    page?: string;
  }>;
};

async function GalleryContent({
  page,
}: {
  page: number;
}) {
  const gallery = await getGalleryPhotos(page, 12);

  if (gallery.data.length === 0) {
    return (
      <div className="py-16 text-center text-gray-600">
        No event photos available yet.
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {gallery.data.map((photo) => (
          <article
            key={photo.id}
            className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
          >
            <GalleryImage
              src={photo.imageUrl}
              alt={photo.caption || photo.eventTitle}
            />

            <div className="p-5">
              <h2 className="text-lg font-bold text-gray-900">
                {photo.eventTitle}
              </h2>

              {photo.caption && (
                <p className="mt-2 text-sm text-gray-600">
                  {photo.caption}
                </p>
              )}

              <p className="mt-3 text-xs text-gray-500">
                {new Date(photo.eventDate).toLocaleDateString(
                  "en-PH",
                  {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    timeZone: "Asia/Manila",
                  },
                )}
              </p>
            </div>
          </article>
        ))}
      </div>

      <nav
        aria-label="Gallery pagination"
        className="mt-10 flex items-center justify-center gap-4"
      >
        {gallery.meta.hasPreviousPage && (
          <a
            href={`/gallery?page=${page - 1}`}
            className="rounded-lg border px-5 py-2 hover:bg-gray-100"
          >
            Previous
          </a>
        )}

        <span className="text-sm text-gray-600">
          Page {gallery.meta.page} of {gallery.meta.totalPages}
        </span>

        {gallery.meta.hasNextPage && (
          <a
            href={`/gallery?page=${page + 1}`}
            className="rounded-lg border px-5 py-2 hover:bg-gray-100"
          >
            Next
          </a>
        )}
      </nav>
    </>
  );
}

async function GallerySection({
  searchParams,
}: GalleryPageProps) {
  const params = await searchParams;
  const requestedPage = Number(params.page ?? "1");

  const page =
    Number.isSafeInteger(requestedPage) &&
    requestedPage > 0
      ? requestedPage
      : 1;

  return <GalleryContent page={page} />;
}

export default function GalleryPage({
  searchParams,
}: GalleryPageProps) {
  return (
    <main className="min-h-screen bg-gray-50 px-6 py-12 text-gray-900">
      <section className="mx-auto max-w-6xl">
        <header className="mb-12 text-center">
          <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-amber-700">
            Our Church Community
          </p>

          <h1 className="text-4xl font-bold sm:text-5xl">
            Event Photo Gallery
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-gray-600">
            Explore memorable moments from our worship services,
            celebrations, and church activities.
          </p>
        </header>

        <Suspense
          fallback={
            <p className="py-16 text-center text-gray-600">
              Loading event photos...
            </p>
          }
        >
          <GallerySection searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
