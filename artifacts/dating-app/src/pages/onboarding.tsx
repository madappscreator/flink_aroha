import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useLocation } from "wouter";
import { useUpsertProfile } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";
import { UpsertProfileBodyGender } from "@workspace/api-client-react/src/generated/api.schemas";

export default function Onboarding() {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const upsertProfile = useUpsertProfile();

  const [formData, setFormData] = useState({
    displayName: user?.displayName || "",
    gender: "female" as UpsertProfileBodyGender,
    age: "",
    bio: "",
    photoUrl: user?.photoURL || "",
    location: "",
    callRatePerMinute: "50",
  });

  if (loading) return null;
  if (!user) {
    setLocation("/auth/login");
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.displayName || !formData.age) {
      toast({ title: "Please fill all required fields", variant: "destructive" });
      return;
    }

    try {
      await upsertProfile.mutateAsync({
        data: {
          firebaseUid: user.uid,
          email: user.email || "",
          displayName: formData.displayName,
          gender: formData.gender,
          age: parseInt(formData.age),
          bio: formData.bio,
          photoUrl: formData.photoUrl,
          location: formData.location,
          callRatePerMinute: formData.gender === "female" ? parseInt(formData.callRatePerMinute) : null,
          interests: [],
        }
      });
      setLocation("/discover");
    } catch (error) {
      toast({ title: "Failed to save profile", variant: "destructive" });
    }
  };

  return (
    <div className="min-h-screen bg-background py-12 px-4 flex justify-center">
      <Card className="w-full max-w-xl glass-card border-none">
        <CardHeader>
          <CardTitle className="text-3xl font-serif">Complete your profile</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            
            <div className="space-y-2">
              <Label>I am a...</Label>
              <RadioGroup 
                value={formData.gender} 
                onValueChange={(val: UpsertProfileBodyGender) => setFormData({...formData, gender: val})}
                className="flex gap-4"
              >
                <div className="flex items-center space-x-2 border rounded-xl p-4 flex-1 cursor-pointer hover:bg-muted/50 transition-colors">
                  <RadioGroupItem value="female" id="female" />
                  <Label htmlFor="female" className="cursor-pointer w-full">Woman</Label>
                </div>
                <div className="flex items-center space-x-2 border rounded-xl p-4 flex-1 cursor-pointer hover:bg-muted/50 transition-colors">
                  <RadioGroupItem value="male" id="male" />
                  <Label htmlFor="male" className="cursor-pointer w-full">Man</Label>
                </div>
              </RadioGroup>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Display Name</Label>
                <Input 
                  id="name" 
                  value={formData.displayName} 
                  onChange={(e) => setFormData({...formData, displayName: e.target.value})} 
                  placeholder="Your name" 
                  className="h-12 bg-background"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="age">Age</Label>
                <Input 
                  id="age" 
                  type="number" 
                  value={formData.age} 
                  onChange={(e) => setFormData({...formData, age: e.target.value})} 
                  placeholder="24" 
                  className="h-12 bg-background"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="photo">Photo URL</Label>
              <Input 
                id="photo" 
                value={formData.photoUrl} 
                onChange={(e) => setFormData({...formData, photoUrl: e.target.value})} 
                placeholder="https://..." 
                className="h-12 bg-background"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="location">Location</Label>
              <Input 
                id="location" 
                value={formData.location} 
                onChange={(e) => setFormData({...formData, location: e.target.value})} 
                placeholder="New York, NY" 
                className="h-12 bg-background"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="bio">About You</Label>
              <Textarea 
                id="bio" 
                value={formData.bio} 
                onChange={(e) => setFormData({...formData, bio: e.target.value})} 
                placeholder="What makes you interesting?" 
                className="resize-none h-24 bg-background"
              />
            </div>

            {formData.gender === "female" && (
              <div className="space-y-2 p-4 bg-primary/5 rounded-xl border border-primary/20">
                <Label htmlFor="rate" className="text-primary font-medium">Video Call Rate (Coins per minute)</Label>
                <Input 
                  id="rate" 
                  type="number" 
                  value={formData.callRatePerMinute} 
                  onChange={(e) => setFormData({...formData, callRatePerMinute: e.target.value})} 
                  className="h-12 bg-background"
                />
                <p className="text-xs text-muted-foreground mt-1">Set the amount you want to earn per minute of video calling.</p>
              </div>
            )}

            <Button type="submit" className="w-full h-12 rounded-full mt-8" disabled={upsertProfile.isPending}>
              {upsertProfile.isPending ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : null}
              Start Connecting
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
