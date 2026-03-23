import { Button } from '@/components/ui/button';
import { useLocation } from 'wouter';

export default function Home() {
  const [, setLocation] = useLocation();
  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30">
      <div className="text-center space-y-4">
        <h1 className="text-3xl font-bold">Bet Manager</h1>
        <p className="text-muted-foreground">Controle simples de apostas com Supabase.</p>
        <Button onClick={() => setLocation('/')}>Entrar no painel</Button>
      </div>
    </div>
  );
}
