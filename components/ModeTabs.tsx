'use client';

import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import CategoryPicker from './CategoryPicker';
import SeedInput from './SeedInput';
import QueryChatbot from './QueryChatbot';
import { useRouter } from 'next/navigation';

export default function ModeTabs() {
  const router = useRouter();

  const handleCategoryStart = (categories: string[]) => {
    const cats = categories.join(',');
    router.push(`/deck?cats=${cats}`);
  };

  const handleSeedStart = (seedIds: string[]) => {
    // Browser-compatible base64url encoding
    const jsonStr = JSON.stringify(seedIds);
    const base64 = btoa(jsonStr);
    const base64url = base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    router.push(`/deck?seeds=${base64url}`);
  };

  return (
    <Tabs defaultValue="categories" className="w-full">
      <TabsList className="grid w-full grid-cols-3">
        <TabsTrigger value="categories">Categories</TabsTrigger>
        <TabsTrigger value="seeds">Seed papers</TabsTrigger>
        <TabsTrigger value="ai-assistant">AI Assistant</TabsTrigger>
      </TabsList>

      <TabsContent value="categories">
        <CategoryPicker onSelect={handleCategoryStart} />
      </TabsContent>

      <TabsContent value="seeds">
        <SeedInput onStart={handleSeedStart} />
      </TabsContent>

      <TabsContent value="ai-assistant">
        <div className="mt-4">
          <QueryChatbot />
        </div>
      </TabsContent>
    </Tabs>
  );
}
