import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useLocation } from 'wouter';

export default function AuthPage() {
  const { signIn, signUp, user, loading: authLoading } = useAuth();
  const [, setLocation] = useLocation();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!authLoading && user) {
      setLocation('/');
    }
  }, [authLoading, user, setLocation]);

  const isSignup = mode === 'signup';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const normalizedEmail = email.trim().toLowerCase();
    const trimmedPassword = password.trim();
    const trimmedName = displayName.trim();

    if (!normalizedEmail || !trimmedPassword) {
      toast.error('Preencha e-mail e senha.');
      return;
    }

    if (isSignup && !trimmedName) {
      toast.error('Preencha seu nome.');
      return;
    }

    if (trimmedPassword.length < 6) {
      toast.error('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    try {
      setSubmitting(true);

      if (mode === 'signin') {
        await signIn(normalizedEmail, trimmedPassword);
        toast.success('Login realizado com sucesso.');
        setLocation('/');
        return;
      }

      await signUp(normalizedEmail, trimmedPassword, trimmedName);

      toast.success(
        'Conta criada com sucesso. Se o sistema não entrar automaticamente, confira seu e-mail ou faça login com os mesmos dados.',
      );

      setMode('signin');
    } catch (error: any) {
      const message =
        error?.message ||
        'Não foi possível continuar. Tente novamente.';

      if (message.toLowerCase().includes('email not confirmed')) {
        toast.error('Seu e-mail ainda não foi confirmado.');
      } else if (message.toLowerCase().includes('invalid login credentials')) {
        toast.error('E-mail ou senha inválidos.');
      } else if (message.toLowerCase().includes('user already registered')) {
        toast.error('Esse e-mail já está cadastrado.');
      } else {
        toast.error(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-sm text-muted-foreground">Carregando...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <div className="rounded-3xl border bg-card p-8 flex flex-col justify-between">
          <div>
            <div className="text-sm font-medium text-primary mb-3">Bet Manager</div>
            <h1 className="text-4xl font-bold tracking-tight mb-4">
              Controle suas apostas com segurança e acesso privado.
            </h1>
            <p className="text-muted-foreground text-lg leading-relaxed">
              Entre com sua conta para acessar apenas seus próprios dados:
              operações, casas, contas, relatórios e movimentações.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-8 text-sm">
            <div className="rounded-2xl bg-muted p-4">
              <div className="font-semibold">Login seguro</div>
              <div className="text-muted-foreground mt-1">
                Autenticação protegida com Supabase.
              </div>
            </div>

            <div className="rounded-2xl bg-muted p-4">
              <div className="font-semibold">Dados isolados</div>
              <div className="text-muted-foreground mt-1">
                Cada usuário acessa apenas o próprio ambiente.
              </div>
            </div>

            <div className="rounded-2xl bg-muted p-4">
              <div className="font-semibold">Use de qualquer lugar</div>
              <div className="text-muted-foreground mt-1">
                Acesse no computador ou celular com a mesma conta.
              </div>
            </div>
          </div>
        </div>

        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle>{isSignup ? 'Criar conta' : 'Entrar'}</CardTitle>
            <CardDescription>
              {isSignup
                ? 'Crie sua conta para começar com seu ambiente privado.'
                : 'Use seu e-mail e senha para acessar o sistema.'}
            </CardDescription>
          </CardHeader>

          <CardContent>
            <Tabs value={mode} onValueChange={(value) => setMode(value as 'signin' | 'signup')}>
              <TabsList className="grid grid-cols-2 mb-6">
                <TabsTrigger value="signin">Entrar</TabsTrigger>
                <TabsTrigger value="signup">Criar conta</TabsTrigger>
              </TabsList>
            </Tabs>

            <form onSubmit={handleSubmit} className="space-y-4">
              {isSignup && (
                <label className="block space-y-2 text-sm font-medium">
                  <span>Nome</span>
                  <Input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Seu nome"
                    autoComplete="name"
                  />
                </label>
              )}

              <label className="block space-y-2 text-sm font-medium">
                <span>E-mail</span>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seuemail@exemplo.com"
                  autoComplete="email"
                />
              </label>

              <label className="block space-y-2 text-sm font-medium">
                <span>Senha</span>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo de 6 caracteres"
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                />
              </label>

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Aguarde...' : isSignup ? 'Criar conta' : 'Entrar'}
              </Button>

              {isSignup && (
                <p className="text-xs text-muted-foreground text-center">
                  Ao criar sua conta, seu espaço será preparado automaticamente com
                  configurações iniciais e plano gratuito.
                </p>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
