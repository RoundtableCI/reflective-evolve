import Link from "next/link";

export function RunNotFound({ id }: { id: string }) {
  return (
    <div className="grid gap-4 p-8">
      <p className="label">Run not found</p>
      <h1 className="display text-5xl">No run called {id}.</h1>
      <Link href="/run/run-a-lru" className="btn w-fit">
        Open the sample run
      </Link>
    </div>
  );
}
