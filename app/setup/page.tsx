const SUPABASE_API_SETTINGS_URL = 'https://supabase.com/dashboard/project/_/settings/api'

export default function SupabaseSetupPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-12 text-foreground">
      <section className="w-full max-w-xl rounded-2xl border border-border bg-card p-8 shadow-sm sm:p-10">
        <p className="text-sm font-medium uppercase tracking-[0.18em] text-primary">One-time setup</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold">Connect your Supabase project</h1>
        <p className="mt-4 leading-7 text-muted-foreground">
          The app needs your project URL and its public anon key. Find them in your Supabase project&apos;s
          API settings, then add them to the local environment file.
        </p>

        <a
          className="mt-6 inline-flex rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          href={SUPABASE_API_SETTINGS_URL}
          rel="noreferrer"
          target="_blank"
        >
          Open Supabase API settings
        </a>

        <ol className="mt-8 list-decimal space-y-3 pl-5 text-sm leading-6">
          <li>Open <code className="rounded bg-muted px-1.5 py-0.5">.env.local</code> in the project root.</li>
          <li>Paste the project URL and anon/public key after the equals signs.</li>
          <li>Save the file and restart the Next.js development server.</li>
        </ol>

        <pre className="mt-5 overflow-x-auto rounded-lg bg-muted p-4 text-sm leading-6">
          <code>{'NEXT_PUBLIC_SUPABASE_URL=\nNEXT_PUBLIC_SUPABASE_ANON_KEY='}</code>
        </pre>

        <p className="mt-5 text-xs leading-5 text-muted-foreground">
          Use only the public anon key here. Never put your service_role key in a
          <code className="px-1">NEXT_PUBLIC_</code> variable or share it in chat.
        </p>
      </section>
    </main>
  )
}
