import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { signInWithGoogle } from "@/lib/firebase";
import { useLocation } from "wouter";
import { useGetMyProfile } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HeartPulse, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Login() {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const { toast } = useToast();

  const { data: profile, isLoading: profileLoading, error: profileError } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid, retry: false } }
  );

  useEffect(() => {
    if (!loading && user && !profileLoading) {
      if (profile) {
        setLocation("/discover");
      } else if (profileError) {
        // Assume 404 means no profile
        setLocation("/onboarding");
      }
    }
  }, [user, loading, profile, profileError, profileLoading, setLocation]);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      toast({ title: "Authentication Failed", variant: "destructive" });
      setIsLoggingIn(false);
    }
  };

  if (loading || (user && profileLoading)) {
    return <div className="min-h-screen bg-background flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-background relative overflow-hidden">
      {/* Decorative background elements */}
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-primary/20 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-accent/20 rounded-full blur-[100px] pointer-events-none" />

      <Card className="w-full max-w-md mx-4 glass-card border-none shadow-2xl relative z-10">
        <CardHeader className="text-center space-y-4 pt-8">
          <div className="mx-auto w-16 h-16 bg-primary/20 rounded-full flex items-center justify-center mb-2">
            <HeartPulse className="w-8 h-8 text-primary" />
          </div>
          <CardTitle className="text-4xl font-serif tracking-tight text-foreground">SoulCall</CardTitle>
          <CardDescription className="text-lg text-muted-foreground max-w-[280px] mx-auto">
            Where attraction meets connection. Premium, intimate, exclusive.
          </CardDescription>
        </CardHeader>
        <CardContent className="pb-8 pt-4 px-8">
          <Button 
            className="w-full h-12 text-md rounded-full shadow-lg hover:shadow-xl transition-all" 
            onClick={handleGoogleLogin}
            disabled={isLoggingIn}
          >
            {isLoggingIn ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : null}
            Continue with Google
          </Button>
          <p className="text-center text-xs text-muted-foreground mt-6">
            By continuing, you agree to our Terms of Service and Privacy Policy.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
