// Rich clickable categories for Expenses & Income (with custom SVG icon keys)

export const EXPENSE_CATEGORIES = [
  {
    id: 'mercado',
    name: 'Mercado',
    icon: 'cart',
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.14)',
    idealPct: 15,
    placeholder: 'Ex: Supermercado, Hortifruti, Açougue'
  },
  {
    id: 'alimentacao',
    name: 'Alimentação',
    icon: 'utensils',
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.14)',
    idealPct: 10,
    placeholder: 'Ex: Restaurante, Delivery, Padaria, Café'
  },
  {
    id: 'internet',
    name: 'Internet',
    icon: 'wifi',
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.14)',
    idealPct: 3,
    placeholder: 'Ex: Internet Fibra Óptica, Wi-Fi residencial'
  },
  {
    id: 'celular',
    name: 'Celular',
    icon: 'smartphone',
    color: '#06b6d4',
    bg: 'rgba(6, 182, 212, 0.14)',
    idealPct: 2,
    placeholder: 'Ex: Plano Vivo/Claro/Tim, Recarga'
  },
  {
    id: 'cartao_credito',
    name: 'Cartão de Crédito',
    icon: 'creditCard',
    color: '#f43f5e',
    bg: 'rgba(244, 63, 94, 0.14)',
    idealPct: 15,
    placeholder: 'Ex: Fatura Nubank, Itaú, Inter'
  },
  {
    id: 'gastos_pessoais',
    name: 'Gastos Pessoais',
    icon: 'shoppingBag',
    color: '#ec4899',
    bg: 'rgba(236, 72, 153, 0.14)',
    idealPct: 8,
    placeholder: 'Ex: Roupas, Barbeiro/Salão, Cuidados pessoais'
  },
  {
    id: 'moradia',
    name: 'Moradia',
    icon: 'home',
    color: '#6366f1',
    bg: 'rgba(99, 102, 241, 0.14)',
    idealPct: 30,
    placeholder: 'Ex: Aluguel, Condomínio, IPTU'
  },
  {
    id: 'contas',
    name: 'Energia & Água',
    icon: 'zap',
    color: '#eab308',
    bg: 'rgba(234, 179, 8, 0.14)',
    idealPct: 6,
    placeholder: 'Ex: Conta de Luz, Água, Gás'
  },
  {
    id: 'transporte',
    name: 'Transporte',
    icon: 'car',
    color: '#14b8a6',
    bg: 'rgba(20, 184, 166, 0.14)',
    idealPct: 10,
    placeholder: 'Ex: Combustível, Uber, Estacionamento'
  },
  {
    id: 'saude',
    name: 'Saúde',
    icon: 'heartPulse',
    color: '#fb7185',
    bg: 'rgba(251, 113, 133, 0.14)',
    idealPct: 8,
    placeholder: 'Ex: Farmácia, Plano de Saúde, Academia'
  },
  {
    id: 'lazer',
    name: 'Lazer & Assinaturas',
    icon: 'film',
    color: '#a855f7',
    bg: 'rgba(168, 85, 247, 0.14)',
    idealPct: 7,
    placeholder: 'Ex: Cinema, Streaming, Viagem, Bar'
  },
  {
    id: 'educacao',
    name: 'Educação',
    icon: 'book',
    color: '#0ea5e9',
    bg: 'rgba(14, 165, 233, 0.14)',
    idealPct: 8,
    placeholder: 'Ex: Curso, Faculdade, Livros'
  },
  {
    id: 'investimentos',
    name: 'Investimentos',
    icon: 'trendingUp',
    color: '#22c55e',
    bg: 'rgba(34, 197, 94, 0.14)',
    idealPct: 20,
    placeholder: 'Ex: Reserva de emergência, Tesouro, CDB'
  },
  {
    id: 'outros',
    name: 'Outros',
    icon: 'grid',
    color: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.16)',
    idealPct: 5,
    placeholder: 'Digite qualquer outra despesa...'
  }
];

export const INCOME_CATEGORIES = [
  {
    id: 'salario',
    name: 'Salário',
    icon: 'briefcase',
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.14)',
    placeholder: 'Ex: Salário mensal, Pró-labore, Adiantamento'
  },
  {
    id: 'freelance',
    name: 'Renda Extra',
    icon: 'rocket',
    color: '#06b6d4',
    bg: 'rgba(6, 182, 212, 0.14)',
    placeholder: 'Ex: Freelance, Consultoria, Projeto extra'
  },
  {
    id: 'rendimentos',
    name: 'Rendimentos',
    icon: 'trendingUp',
    color: '#22c55e',
    bg: 'rgba(34, 197, 94, 0.14)',
    placeholder: 'Ex: Dividendos, Juros CDB, Poupança'
  },
  {
    id: 'beneficios',
    name: 'Benefícios',
    icon: 'ticket',
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.14)',
    placeholder: 'Ex: Vale Refeição, Vale Alimentação'
  },
  {
    id: 'bonus',
    name: 'Comissão / Bônus',
    icon: 'award',
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.14)',
    placeholder: 'Ex: 13º, PLR, Comissão de vendas'
  },
  {
    id: 'vendas',
    name: 'Vendas',
    icon: 'tag',
    color: '#a855f7',
    bg: 'rgba(168, 85, 247, 0.14)',
    placeholder: 'Ex: Venda de item usado, Desapego'
  },
  {
    id: 'reembolsos',
    name: 'Reembolsos',
    icon: 'refresh',
    color: '#14b8a6',
    bg: 'rgba(20, 184, 166, 0.14)',
    placeholder: 'Ex: Cashback, Reembolso corporativo'
  },
  {
    id: 'outros_entrada',
    name: 'Outros',
    icon: 'grid',
    color: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.16)',
    placeholder: 'Qualquer outra entrada de dinheiro...'
  }
];

export const PAYMENT_METHODS = [
  'Pix',
  'Cartão de Crédito',
  'Cartão de Débito',
  'Dinheiro',
  'Boleto',
  'Transferência'
];

export function getCategoryById(id, type = 'expense') {
  const list = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  return (
    list.find((c) => c.id === id) ||
    EXPENSE_CATEGORIES.find((c) => c.id === id) ||
    INCOME_CATEGORIES.find((c) => c.id === id) || {
      id: 'outros',
      name: 'Outros',
      icon: 'grid',
      color: '#94a3b8',
      bg: 'rgba(148, 163, 184, 0.16)',
      idealPct: 5
    }
  );
}
