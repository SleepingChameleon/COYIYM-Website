
import Link from "next/link";

export default function Navbar() {
  return (
    <header className="border-b border-gray-200 bg-white">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <Link
          href="/"
          className="text-xl font-bold text-amber-700"
        >
          Church Website
        </Link>

        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="font-medium text-gray-700 hover:text-amber-700"
          >
            Home
          </Link>

          <Link
            href="/gallery"
            className="font-medium text-gray-700 hover:text-amber-700"
          >
            Gallery
          </Link>
        </div>
      </nav>
    </header>
  );
}
