import { Suspense } from "react";

type Post = {
  id: number;
  title: string;
  slug: string;
  section: string;
  summary: string | null;
  body: string | null;
  publishedAt: string | null;
};


async function getPublishedPosts(): Promise<Post[]> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;

  if (!apiUrl) {
    console.error("NEXT_PUBLIC_API_URL is not configured.");
    return [];
  }

  try {
    const response = await fetch(`${apiUrl}/posts/public`, {
      cache: "no-store",
    });

    if (!response.ok) {
      console.error("Failed to fetch posts:", response.status);
      return [];
    }

    return (await response.json()) as Post[];
  } catch (error) {
    console.error("Could not load published posts:", error);
    return [];
  }
}



async function PublishedPosts() {
  const posts = await getPublishedPosts();

  if (posts.length === 0) {
    return (
      <p className="py-10 text-center text-gray-600">
        No announcements available yet.
      </p>
    );
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {posts.map((post) => (
        <article
          key={post.id}
          className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
        >
          <p className="mb-3 text-sm font-semibold uppercase text-amber-700">
            {post.section}
          </p>

          <h2 className="text-2xl font-bold">{post.title}</h2>

          {post.publishedAt && (
            <p className="mt-2 text-sm text-gray-500">
              Published {new Date(post.publishedAt).toLocaleDateString()}
            </p>
          )}

          {post.summary && (
            <p className="mt-4 leading-7 text-gray-700">
              {post.summary}
            </p>
          )}

          {!post.summary && post.body && (
            <p className="mt-4 leading-7 text-gray-700">{post.body}</p>
          )}
        </article>
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <main className="min-h-screen bg-gray-50 px-6 py-12 text-gray-900">
      <section className="mx-auto max-w-5xl">
        <header className="mb-12 text-center">
          <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-amber-700">
            Our Church Community
          </p>

          <h1 className="text-4xl font-bold sm:text-5xl">
            Church Announcements
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-gray-600">
            Stay updated with the latest news, announcements, and activities
            from our church.
          </p>
        </header>

        <Suspense fallback={<p className="py-10 text-center">Loading announcements...</p>}>
          <PublishedPosts />
        </Suspense>
      </section>
    </main>
  );
}
