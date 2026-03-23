# Gerenciador de Apostas Esportivas - TODO

## Fase 1: Banco de Dados e APIs Backend
- [x] Criar schema do banco de dados (casas, operações, apostas, movimentações)
- [x] Implementar migrations SQL
- [x] Criar helpers de consulta no server/db.ts
- [x] Implementar routers tRPC para casas de apostas
- [x] Implementar routers tRPC para operações
- [x] Implementar routers tRPC para apostas
- [x] Implementar routers tRPC para movimentações
- [x] Implementar routers tRPC para dashboard

## Fase 2: Dashboard
- [x] Criar layout do dashboard com DashboardLayout
- [x] Implementar cards de métricas (saldo, lucro hoje, lucro semana, lucro mês, lucro total, ROI)
- [x] Implementar gráfico de evolução de banca
- [x] Implementar gráfico de lucro diário
- [x] Implementar gráfico de lucro mensal
- [x] Implementar tabela de operações recentes
- [x] Integrar dados reais do backend

## Fase 3: Casas de Apostas e Operações
- [x] Criar página de Casas de Apostas
- [x] Implementar CRUD de casas de apostas
- [x] Criar página de Operações (placeholder)
- [ ] Implementar listagem de operações com filtros
- [ ] Implementar edição de operações
- [ ] Implementar exclusão de operações

## Fase 4: Registro de Apostas e Movimentações
- [ ] Criar formulário de registro de operações
- [ ] Implementar seleção de tipo de operação
- [ ] Implementar adição de múltiplas apostas por operação
- [ ] Implementar campos de aposta (casa, odds, stake, tipo)
- [ ] Implementar cálculos automáticos (liability, comissão exchange)
- [ ] Implementar seleção de resultado da operação
- [ ] Criar página de Movimentações de Banca
- [ ] Implementar CRUD de movimentações (depósito, saque, transferência)

## Fase 5: Relatórios e Configurações
- [ ] Criar página de Relatórios
- [ ] Implementar relatório diário
- [ ] Implementar relatório semanal
- [ ] Implementar relatório mensal
- [ ] Implementar relatório anual
- [ ] Implementar filtros de relatórios
- [ ] Criar página de Configurações
- [ ] Implementar preferências de usuário

## Fase 6: Testes e Refinamentos
- [ ] Testes unitários com Vitest
- [ ] Validação de cálculos financeiros
- [ ] Testes de fluxo de usuário
- [ ] Refinamentos de UI/UX
- [ ] Otimizações de performance
- [ ] Entrega final


## Fase 2b: Lógica Avançada de Apostas
- [x] Adicionar tipos de operação: Simples, Duplo, Arbitragem, Odds Boost, FreeBet, FreeBet Extraction
- [x] Implementar cálculos de Odds Boost (25%, 30%, 50%)
- [x] Implementar regras de FreeBet (não subtrai stake, só lucro)
- [x] Implementar regras de FreeBet Extraction (1 normal + 1 exchange)
- [x] Implementar cálculos de liability para apostas Lay
- [x] Implementar comissão de exchange (4.5%) apenas quando aposta ganha
- [x] Criar lógica de atualização automática de saldos
- [x] Implementar cálculos de profit com boost
- [x] Adicionar campo Boost Type (None, 25%, 30%, 50%)


## Fase 3: Página de Operações com Listagem
- [x] Criar tabela de operações com colunas (data, evento, tipo, stake, lucro, resultado)
- [x] Implementar filtros por data, casa de apostas e tipo de operação
- [x] Adicionar botões para marcar Green/Red
- [x] Implementar edição de resultados
- [x] Adicionar visualização detalhada de operação
- [x] Implementar exclusão de operações

## Fase 4: Movimentações de Banca
- [x] Criar página de movimentações com listagem
- [x] Implementar formulário de depósito
- [x] Implementar formulário de saque
- [x] Implementar formulário de transferência entre casas
- [x] Adicionar atualização automática de saldos
- [x] Criar histórico de movimentações

## Fase 5: Relatórios Financeiros
- [x] Criar dashboard de relatórios
- [x] Gráfico de lucro por casa de apostas
- [x] Gráfico de ROI por tipo de operação
- [x] Tabela de estatísticas por período
- [x] Filtros por data e casa de apostas
- [ ] Exportação de relatórios


## Fase 6: Sistema de Controle de Saldos de Casas de Apostas
- [x] Adicionar campos current_balance, total_deposit, total_withdraw, total_profit na tabela bookmakers
- [x] Implementar cálculo automático de saldos ao criar/editar/deletar apostas
- [x] Implementar cálculo automático de saldos ao criar/editar/deletar movimentações
- [x] Implementar regra: aposta normal subtrai stake do saldo
- [x] Implementar regra: aposta lay subtrai liability do saldo
- [x] Implementar regra: freebet não subtrai stake
- [x] Implementar regra: resultado GREEN adiciona lucro (com comissão exchange se aplicável)
- [x] Implementar regra: resultado RED não altera saldo (já foi subtraído)
- [x] Implementar regra: resultado CASHOUT permite lucro/prejuízo manual
- [x] Criar função de recálculo completo de saldos
- [x] Adicionar botão "Recalcular Saldos" na página de Casas de Apostas
- [x] Atualizar página Bookmakers com colunas de saldo, depósitos, saques e lucro


## Fase 7: Correção de Lógica de Cálculo de Saldos
- [x] Corrigir calculateBetImpact para considerar estado "pending" corretamente
- [x] Implementar subtração de stake/liability quando operação é criada com resultado "pending"
- [x] Implementar adição de lucro quando resultado muda para "green"
- [x] Implementar reversão de stake quando resultado muda para "red"
- [x] Implementar suporte a cashout profit manual
- [x] Testar fluxo completo: criar operação → marcar green → verificar saldo
- [x] Testar fluxo: criar operação → marcar red → verificar saldo
- [x] Testar fluxo: criar operação com resultado já definido


## Fase 8: Correção de Erro de Inserção de Apostas
- [x] Corrigir erro na inserção de bets - operationId não está sendo passado corretamente
- [x] Verificar tipos de dados dos campos na tabela bets
- [x] Validar mapeamento de valores no routers.ts
- [x] Testar inserção de aposta com sucesso


## Fase 9: Visualização de Operações Agrupadas com Apostas Individuais
- [x] Redesenhar página de Operações para exibir cards/quadrados por operação
- [x] Agrupar todas as apostas dentro de cada card de operação
- [x] Adicionar botões Green/Red para cada aposta individual
- [x] Permitir múltiplos greens na mesma operação (arbitragem/duplo green)
- [x] Atualizar saldos automaticamente ao marcar resultado de aposta
- [x] Exibir resumo de stake, lucro potencial e lucro realizado por operação
- [ ] Adicionar modal com detalhes completos da operação
- [x] Implementar filtros por status (pendente, parcialmente finalizado, finalizado)


## Fase 10: Redesenho da Página de Operações
- [x] Converter página de Operações de cards para lista simples
- [x] Exibir nome do evento, data, tipo de operação e lucro na lista
- [x] Implementar modal/drawer ao clicar em operação
- [x] Mostrar detalhes completos no modal: casas, odds, stake, valores
- [x] Adicionar botões Green/Red no modal para cada aposta
- [x] Atualizar lista após marcar resultado
- [ ] Adicionar filtros por status, tipo e período


## Fase 11: Correção de Status de Aposta e Lucro Diário
- [x] Corrigir atualização de status de aposta (green/red) no modal
- [x] Verificar se updateBetResult está salvando corretamente no banco
- [x] Corrigir cálculo de lucro diário no dashboard
- [x] Implementar refetch automático de dados após marcar resultado
- [x] Validar se saldos das casas estão sendo atualizados corretamente


## Fase 12: Testes de Validação de Cálculos e Saldos
- [x] Criar testes para validação de saldo ao adicionar depósito
- [x] Criar testes para validação de saldo ao adicionar saque
- [x] Criar testes para validação de saldo ao transferir entre casas
- [x] Criar testes para aposta normal (stake, return, profit)
- [x] Criar testes para aposta exchange (liability, comissão)
- [x] Criar testes para freebet (sem subtração de stake)
- [x] Criar testes para odds boost (25%, 30%, 50%)
- [x] Criar testes para múltiplas apostas em uma operação
- [x] Criar testes para mudança de resultado (pending → green/red/cashout)
- [x] Criar testes para deleção e edição de apostas
- [x] Criar testes para recálculo completo de saldos
- [x] Implementar função de validação de integridade de dados
- [x] Executar todos os testes e validar resultados
