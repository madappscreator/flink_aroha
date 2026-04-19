import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Flame, Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-background gap-6 p-6 text-center">
      <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-orange-400/20 to-violet-600/20 flex items-center justify-center">
        <Flame className="w-10 h-10 text-primary opacity-50" />
      </div>
      <div>
        <h1 className="text-6xl font-bold text-muted-foreground/30 mb-2">404</h1>
        <h2 className="text-2xl font-bold mb-2">Page not found</h2>
        <p className="text-muted-foreground max-w-xs">
          Looks like this page doesn't exist. Head back to discover new connections.
        </p>
      </div>
      <Link href="/discover">
        <Button className="rounded-full gap-2 bg-gradient-to-r from-orange-400 to-violet-600 border-0">
          <Home className="w-4 h-4" />
          Go to Discover
        </Button>
      </Link>
    </div>
  );
}
