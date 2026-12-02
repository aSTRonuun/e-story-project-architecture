import { useEffect, useMemo, useState } from 'react';
import { checkoutErrorMessage } from './checkout-error';

type Product = {
  id: number;
  name: string;
  subtitle: string;
  price: number;
  category: 'Mesa' | 'Som' | 'Imagem';
  stock: number;
  color: string;
  tag?: string;
};

type CartLine = {
  product: Product;
  quantity: number;
};

type CheckoutResponse = {
  pedidoId?: number;
  status?: string;
  total?: number;
  pagamentoSolicitado?: string;
  erro?: string;
};

type TrackedOrder = {
  pedidoId: number;
  clienteId: string;
};

type OrderStatusResponse = {
  status: string;
  pedidoId?: number;
  clienteId?: string;
  total?: number;
  criadoEm?: string;
  atualizadoEm?: string;
  itens?: {
    produtoId: number;
    nome: string;
    precoUnitario: number;
    quantidade: number;
  }[];
};

type OrderNotification = {
  id: number;
  pedidoId: number;
  canal: string;
  mensagem: string;
  enviadoEm: string;
};

class CheckoutRequestError extends Error {
  readonly status: number;

  constructor(status: number, message?: string) {
    super(message);
    this.status = status;
  }
}

const products: Product[] = [
  {
    id: 1,
    name: 'Teclado',
    subtitle: 'Teclas macias, ideias soltas.',
    price: 99.95,
    category: 'Mesa',
    stock: 100,
    color: 'lavender',
    tag: 'queridinho',
  },
  {
    id: 2,
    name: 'Mouse',
    subtitle: 'Pequeno gesto, grande movimento.',
    price: 49.9,
    category: 'Mesa',
    stock: 100,
    color: 'peach',
    tag: 'essencial',
  },
  {
    id: 3,
    name: 'Monitor',
    subtitle: 'Mais espaço para enxergar longe.',
    price: 899.9,
    category: 'Imagem',
    stock: 20,
    color: 'blue',
  },
  {
    id: 4,
    name: 'Headset',
    subtitle: 'Um cantinho só seu, onde estiver.',
    price: 149.9,
    category: 'Som',
    stock: 50,
    color: 'green',
    tag: 'som bom',
  },
  {
    id: 5,
    name: 'Webcam',
    subtitle: 'Presença boa até nos dias remotos.',
    price: 199.9,
    category: 'Imagem',
    stock: 30,
    color: 'yellow',
  },
];

const categories = ['Tudo', 'Mesa', 'Som', 'Imagem'] as const;
type Category = (typeof categories)[number];

type PaymentMethod = 'cartao' | 'pix' | 'boleto';

const paymentMethodLabels: Record<PaymentMethod, string> = {
  cartao: 'Cartão de crédito',
  pix: 'Pix',
  boleto: 'Boleto',
};

const money = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    value
  );

function ProductArt({ id }: { id: number }) {
  const productsImages: Record<number, { src: string; alt: string }> = {
    1: { src: '/img/teclado.webp', alt: 'Teclado mecânico gamer' },
    2: { src: '/img/mouse.webp', alt: 'Mouse gamer com fio' },
    3: {
      src: '/img/Monitor-PNG-Background-Image.png',
      alt: 'Monitor gamer widescreen',
    },
    4: { src: '/img/headset.avif', alt: 'Headset gamer over-ear' },
    5: { src: '/img/webcan.png', alt: 'Webcam de alta definição' },
  };
  const productImage = productsImages[id];

  if (!productImage) return <ProductIllustrationFallback id={id} />;

  return <img src={productImage.src} alt={productImage.alt} loading="lazy" />;
}

function ProductIllustrationFallback({ id }: { id: number }) {
  const gradientId = `product-${id}`;
  const labels: Record<number, string> = {
    1: 'Teclado mecânico compacto',
    2: 'Mouse sem fio ergonômico',
    3: 'Monitor widescreen',
    4: 'Headset over-ear',
    5: 'Webcam de alta definição',
  };

  return (
    <svg
      viewBox="0 0 240 180"
      role="img"
      aria-label={labels[id] || 'Produto da loja'}
    >
      <defs>
        <linearGradient id={`${gradientId}-body`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#f8f8fc" />
          <stop offset=".48" stopColor="#c9cad5" />
          <stop offset="1" stopColor="#74778b" />
        </linearGradient>
        <linearGradient id={`${gradientId}-edge`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#44485c" />
          <stop offset="1" stopColor="#171925" />
        </linearGradient>
        <linearGradient id={`${gradientId}-screen`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#9ce8ff" />
          <stop offset=".45" stopColor="#7165dc" />
          <stop offset="1" stopColor="#202743" />
        </linearGradient>
        <radialGradient id={`${gradientId}-lens`}>
          <stop offset="0" stopColor="#87f4ff" />
          <stop offset=".24" stopColor="#293c70" />
          <stop offset=".58" stopColor="#111521" />
          <stop offset=".8" stopColor="#59627c" />
          <stop offset="1" stopColor="#171925" />
        </radialGradient>
      </defs>

      <ellipse cx="120" cy="150" rx="77" ry="10" fill="#090a12" opacity=".34" />

      {id === 1 && (
        <g transform="rotate(-8 120 90)">
          <path
            d="m37 59 147-10 18 58-148 15-19-63Z"
            fill={`url(#${gradientId}-edge)`}
          />
          <path
            d="m42 54 141-10 16 52-143 13-14-55Z"
            fill={`url(#${gradientId}-body)`}
          />
          <path d="m50 61 126-9 2 8-126 10-2-9Z" fill="#282b3a" />
          {[0, 1, 2].map((row) =>
            [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((key) => (
              <g key={`${row}-${key}`}>
                <path
                  d={`M${52 + key * 12.2 + row * 2} ${64 + row * 12}l9-.7 2 8-9 .8-2-8Z`}
                  fill="#3a3d50"
                  opacity=".82"
                />
                <path
                  d={`M${52 + key * 12.2 + row * 2} ${63 + row * 12}l9-.7 1.4 6.4-9 .8-1.4-6.5Z`}
                  fill={row === 2 && key === 4 ? '#ff4d92' : '#f0eff5'}
                />
              </g>
            ))
          )}
          <path d="m82 105 53-4 2 6-53 5-2-7Z" fill="#e8e7ef" />
          <path d="m53 56 119-8" stroke="#fff" strokeWidth="2" opacity=".72" />
        </g>
      )}

      {id === 2 && (
        <g transform="rotate(-12 120 90)">
          <path d="M118 36c-30 0-49 23-49 54v17c0 25 19 40 49 40s49-15 49-40V90c0-31-19-54-49-54Z" fill="#10121c" opacity=".42" transform="translate(0 5)" />
          <path d="M118 32c-29 0-47 22-47 52v19c0 25 18 40 47 40s47-15 47-40V84c0-30-18-52-47-52Z" fill={`url(#${gradientId}-body)`} stroke="#f8f8ff" strokeWidth="2" />
          <path d="M118 34v54m0 0c-18 0-34 7-46 19m46-19c18 0 34 7 46 19" fill="none" stroke="#777b8c" strokeWidth="2" />
          <path d="M118 39v43" stroke="#fff" strokeWidth="1.4" opacity=".65" />
          <rect x="114" y="49" width="8" height="20" rx="4" fill="#55596e" />
          <rect x="116" y="51" width="4" height="15" rx="2" fill="#a9efff" />
          <path d="M84 105c9 13 20 18 34 18s25-5 34-18" fill="none" stroke="#fff" strokeWidth="1" opacity=".5" />
          <circle cx="118" cy="133" r="2" fill="#ff4d92" />
        </g>
      )}

      {id === 3 && (
        <g>
          <path d="M42 35c0-6 5-11 11-11h134c6 0 11 5 11 11v83H42V35Z" fill="#090a12" opacity=".5" transform="translate(0 5)" />
          <path d="M39 31c0-6 5-11 11-11h140c6 0 11 5 11 11v82H39V31Z" fill={`url(#${gradientId}-edge)`} />
          <rect x="45" y="27" width="150" height="70" rx="3" fill={`url(#${gradientId}-screen)`} />
          <circle cx="160" cy="45" r="12" fill="#f6c6ff" opacity=".9" />
          <path d="M45 77c22-25 42-11 58 2s35 12 92-26v44H45V77Z" fill="#212943" opacity=".85" />
          <path d="M45 87c29-16 42 3 65 7s50-9 85-29v32H45V87Z" fill="#3f86a7" opacity=".9" />
          <path d="M104 113h32v21h-32z" fill="#a6a8b7" />
          <path d="M95 133h50l12 8H83l12-8Z" fill="#d3d4de" />
          <path d="M52 32h52" stroke="#fff" strokeWidth="2" opacity=".42" />
          <circle cx="120" cy="104" r="1.5" fill="#9699aa" />
        </g>
      )}

      {id === 4 && (
        <g>
          <path d="M61 94V77a59 59 0 0 1 118 0v17" fill="none" stroke="#11131e" strokeWidth="23" strokeLinecap="round" />
          <path d="M62 88V76a58 58 0 0 1 116 0v12" fill="none" stroke={`url(#${gradientId}-edge)`} strokeWidth="18" strokeLinecap="round" />
          <path d="M75 77a45 45 0 0 1 90 0" fill="none" stroke="#85899c" strokeWidth="3" opacity=".85" />
          <rect x="44" y="76" width="41" height="66" rx="17" fill={`url(#${gradientId}-edge)`} />
          <rect x="48" y="81" width="32" height="54" rx="13" fill={`url(#${gradientId}-body)`} />
          <rect x="53" y="86" width="23" height="44" rx="10" fill="#292c3c" />
          <rect x="155" y="76" width="41" height="66" rx="17" fill={`url(#${gradientId}-edge)`} />
          <rect x="159" y="81" width="32" height="54" rx="13" fill={`url(#${gradientId}-body)`} />
          <rect x="164" y="86" width="23" height="44" rx="10" fill="#292c3c" />
          <path d="M178 125c0 13-9 21-23 21" fill="none" stroke="#aeb0bf" strokeWidth="3" />
          <circle cx="151" cy="146" r="3" fill="#ff4d92" />
          <path d="M57 92v29m112-29v29" stroke="#fff" strokeWidth="1.5" opacity=".32" />
        </g>
      )}

      {id === 5 && (
        <g>
          <path d="m76 95 88-4 19 21-12 13H68l-10-13 18-17Z" fill="#11131e" opacity=".52" />
          <rect x="59" y="52" width="122" height="58" rx="24" fill={`url(#${gradientId}-edge)`} />
          <rect x="65" y="48" width="110" height="52" rx="21" fill={`url(#${gradientId}-body)`} />
          <path d="M77 57c5-7 12-10 21-10" fill="none" stroke="#fff" strokeWidth="2" opacity=".75" />
          <circle cx="120" cy="74" r="24" fill="#313548" />
          <circle cx="120" cy="74" r="20" fill={`url(#${gradientId}-lens)`} />
          <circle cx="120" cy="74" r="11" fill="#121726" stroke="#9ba5bd" strokeWidth="1.5" />
          <circle cx="120" cy="74" r="5" fill="#364b7a" />
          <circle cx="116" cy="69" r="3" fill="#b9f4ff" opacity=".9" />
          <circle cx="163" cy="74" r="3" fill="#ff4d92" />
          <path d="m101 100-8 30h54l-8-30" fill="#c7c9d4" />
          <path d="m93 130-16 10c-3 2-1 6 3 6h80c4 0 6-4 3-6l-16-10" fill={`url(#${gradientId}-edge)`} />
          <path d="M82 137h76" stroke="#f1f0f7" strokeWidth="1.5" opacity=".45" />
        </g>
      )}
    </svg>
  );
}

function Icon({
  name,
  size = 20,
}: {
  name: 'bag' | 'search' | 'plus' | 'minus' | 'close' | 'arrow' | 'spark';
  size?: number;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };
  if (name === 'bag') return <svg {...common}><path d="M5 8h14l1 12H4L5 8Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></svg>;
  if (name === 'search') return <svg {...common}><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4 4" /></svg>;
  if (name === 'plus') return <svg {...common}><path d="M12 5v14M5 12h14" /></svg>;
  if (name === 'minus') return <svg {...common}><path d="M5 12h14" /></svg>;
  if (name === 'close') return <svg {...common}><path d="m18 6-12 12M6 6l12 12" /></svg>;
  if (name === 'arrow') return <svg {...common}><path d="M5 12h14m-6-6 6 6-6 6" /></svg>;
  return <svg {...common}><path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z" /><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" /></svg>;
}

function App() {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [activeCategory, setActiveCategory] = useState<Category>('Tudo');
  const [query, setQuery] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [demoMode, setDemoMode] = useState(false);
  const [simulateDecline, setSimulateDecline] = useState(false);
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>('cartao');
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [checkoutResult, setCheckoutResult] = useState<CheckoutResponse | null>(
    null
  );
  const [checkoutError, setCheckoutError] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null);
  const [trackedOrderStatus, setTrackedOrderStatus] = useState('');
  const [orderDetails, setOrderDetails] = useState<OrderStatusResponse | null>(
    null
  );
  const [trackingActive, setTrackingActive] = useState(false);
  const [trackingRun, setTrackingRun] = useState(0);
  const [trackingMessage, setTrackingMessage] = useState('');
  const [orderDetailsVisible, setOrderDetailsVisible] = useState(false);
  const [orderNotification, setOrderNotification] =
    useState<OrderNotification | null>(null);
  const [notificationVisible, setNotificationVisible] = useState(false);

  useEffect(() => {
    if (!checkoutError) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCheckoutError('');
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [checkoutError]);

  useEffect(() => {
    if (!trackedOrder || !trackingActive) return;
    let stopped = false;
    let timer: number;
    let attempts = 0;
    const maxAttempts = 30;

    const pollOrderAndNotifications = async () => {
      if (stopped) return;
      attempts++;
      let requestFailed = false;

      try {
        const orderQuery = new URLSearchParams({
          clienteId: trackedOrder.clienteId,
        });
        const orderResponse = await fetch(
          `/api/pedidos/${trackedOrder.pedidoId}?${orderQuery}`
        );
        if (orderResponse.ok) {
          const order = (await orderResponse.json()) as OrderStatusResponse;
          setTrackedOrderStatus(order.status);
          setOrderDetails(order);
        } else {
          requestFailed = true;
        }

        const notificationQuery = new URLSearchParams({
          pedidoId: String(trackedOrder.pedidoId),
          clienteId: trackedOrder.clienteId,
        });
        const notificationResponse = await fetch(
          `/api/notificacoes?${notificationQuery}`
        );
        if (notificationResponse.ok) {
          const body = (await notificationResponse.json()) as {
            notificacoes?: OrderNotification[];
          };
          const notification = body.notificacoes?.[0];
          if (notification) {
            setOrderNotification(notification);
            setNotificationVisible(true);
            setTrackingMessage('Pedido e notificação atualizados pelo Gateway.');
            setTrackingActive(false);
            return;
          }
        } else {
          requestFailed = true;
        }
      } catch {
        requestFailed = true;
      }

      if (stopped) return;
      if (attempts >= maxAttempts) {
        setTrackingMessage(
          requestFailed
            ? 'Não conseguimos consultar a atualização agora. Você ainda pode acompanhar este pedido mais tarde.'
            : 'O pedido foi criado, mas a notificação ainda não chegou. A confirmação pode levar alguns instantes.'
        );
        setTrackingActive(false);
        return;
      }

      timer = window.setTimeout(pollOrderAndNotifications, 2000);
    };

    timer = window.setTimeout(pollOrderAndNotifications, 1200);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [trackedOrder, trackingActive, trackingRun]);

  useEffect(() => {
    if (!orderDetailsVisible) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOrderDetailsVisible(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [orderDetailsVisible]);

  const visibleProducts = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('pt-BR');
    return products.filter((product) => {
      const matchesCategory =
        activeCategory === 'Tudo' || product.category === activeCategory;
      const matchesQuery =
        !term ||
        `${product.name} ${product.subtitle}`
          .toLocaleLowerCase('pt-BR')
          .includes(term);
      return matchesCategory && matchesQuery;
    });
  }, [activeCategory, query]);

  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const total = cart.reduce(
    (sum, line) => sum + line.product.price * line.quantity,
    0
  );

  function addToCart(product: Product) {
    setCart((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      if (existing) {
        return current.map((line) =>
          line.product.id === product.id
            ? { ...line, quantity: Math.min(product.stock, line.quantity + 1) }
            : line
        );
      }
      return [...current, { product, quantity: 1 }];
    });
    setCheckoutError('');
    setCheckoutResult(null);
    setTrackingMessage('');
  }

  function changeQuantity(productId: number, amount: number) {
    setCart((current) =>
      current
        .map((line) =>
          line.product.id === productId
            ? {
                ...line,
                quantity: Math.min(line.product.stock, line.quantity + amount),
              }
            : line
        )
        .filter((line) => line.quantity > 0)
    );
    setCheckoutError('');
    setCheckoutResult(null);
    setTrackingMessage('');
  }

  async function checkout() {
    if (!cart.length || isCheckingOut) return;
    setIsCheckingOut(true);
    setCheckoutError('');
    setCheckoutResult(null);
    setTrackedOrder(null);
    setTrackingActive(false);
    setOrderDetails(null);
    setOrderNotification(null);
    setTrackingMessage('');
    const clienteId =
      customerName.trim().toLocaleLowerCase('pt-BR').replace(/\s+/g, '-') ||
      'cliente-demo';
    const itens = cart.map(({ product, quantity }) => ({
      produtoId: product.id,
      quantidade: quantity,
    }));

    try {
      if (demoMode) {
        await new Promise((resolve) => window.setTimeout(resolve, 650));
        const approved = !simulateDecline;
        setCheckoutResult({
          pedidoId: Math.floor(100 + Math.random() * 900),
          status: 'Aguardando pagamento',
          total,
          pagamentoSolicitado: approved ? 'aprovado' : 'recusado',
        });
      } else {
        const response = await fetch('/api/checkout', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ clienteId, itens, simularRecusa: simulateDecline }),
        });
        const body = (await response.json()) as CheckoutResponse;
        if (!response.ok) {
          throw new CheckoutRequestError(response.status, body.erro);
        }
        setCheckoutResult(body);
        if (body.pedidoId) {
          setTrackedOrder({ pedidoId: body.pedidoId, clienteId });
          setTrackedOrderStatus(body.status || 'Aguardando pagamento');
          setTrackingMessage('Acompanhando atualizações do pedido…');
          setTrackingActive(true);
        }
      }
      setCart([]);
    } catch (error) {
      const requestError =
        error instanceof CheckoutRequestError ? error : undefined;
      setCheckoutError(
        checkoutErrorMessage(
          requestError?.status ?? (error instanceof TypeError ? undefined : 500),
          requestError?.message
        )
      );
    } finally {
      setIsCheckingOut(false);
    }
  }

  function refreshTrackedOrder() {
    if (!trackedOrder || trackingActive) return;
    setTrackingMessage('Consultando o pedido e suas notificações…');
    setTrackingActive(true);
    setTrackingRun((current) => current + 1);
  }

  return (
    <div className="app-shell">
      <div className="announcement">
        <Icon name="spark" size={15} />
        <span>Seu espaço. Suas regras. Seu próximo nível.</span>
        <span className="announcement-separator">✳</span>
        <span className="announcement-note">uma loja de demonstração</span>
      </div>

      <header className="site-header">
        <a className="wordmark" href="#inicio" aria-label="Vértice, início">
          VÉRTICE<span>_</span>
        </a>
        <nav className="main-nav" aria-label="Navegação principal">
          <a href="#colecao">Gear</a>
          <a href="#sobre">Manifesto</a>
        </nav>
        <a className="header-cart" href="#sacola" aria-label={`Sacola com ${itemCount} itens`}>
          <Icon name="bag" size={19} />
          <span>Sacola</span>
          <span className="cart-count">{itemCount}</span>
        </a>
      </header>

      <main>
        <section className="hero" id="inicio">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-dot" /> equipamento para quem faz acontecer</p>
            <h1>Não siga<br />o <em>setup.</em><br />Crie o seu.</h1>
            <p className="hero-description">
              Periféricos para transformar foco em performance. Sem ruído.
              Sem pedir licença.
            </p>
            <a className="text-link" href="#colecao">
              montar meu setup <Icon name="arrow" size={17} />
            </a>
            <div className="hero-note">
              <span className="note-star">✳</span>
              <span>jogue alto<br />em cada detalhe</span>
            </div>
          </div>
          <div className="hero-art" aria-label="Ilustração de uma mesa de trabalho">
            <div className="sun-shape" />
            <span className="hero-art-label">modo<br />performance</span>
            <div className="hero-monitor">
              <div className="monitor-screen">
                <div className="screen-sun" />
                <div className="screen-hill hill-back" />
                <div className="screen-hill hill-front" />
                <span className="screen-spark">✳</span>
              </div>
              <div className="monitor-neck" />
              <div className="monitor-foot" />
            </div>
            <div className="hero-keyboard"><span /><span /><span /><span /><span /><span /><span /><span /><i /></div>
            <div className="hero-cup"><div /></div>
            <div className="hero-plant"><i /><i /><i /><b /></div>
            <div className="hero-desk" />
            <div className="hero-postit">NO<br />LIMITS</div>
          </div>
        </section>

        <section className="benefit-strip" aria-label="Sobre a coleção">
          <span>✳ zero distração</span><i />
          <span>✳ performance no comando</span><i />
          <span>✳ jogue no seu nível</span>
        </section>

        <section className="shop-layout" id="colecao">
          <div className="catalog">
            <div className="section-heading">
              <div>
                <p className="eyebrow">01 — seu arsenal começa aqui</p>
                <h2>Gear para <em>ir além.</em></h2>
              </div>
              <span className="product-total">05 objetos <span>↘</span></span>
            </div>

            <div className="catalog-tools">
              <div className="category-list" aria-label="Filtrar por categoria">
                {categories.map((category) => (
                  <button
                    className={`category-button ${activeCategory === category ? 'active' : ''}`}
                    key={category}
                    onClick={() => setActiveCategory(category)}
                    type="button"
                  >
                    {category}
                  </button>
                ))}
              </div>
              <label className="search-box">
                <Icon name="search" size={17} />
                <input
                  aria-label="Buscar objetos"
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="o que você procura?"
                  value={query}
                />
              </label>
            </div>

            <div className="product-grid">
              {visibleProducts.map((product, index) => {
                const inCart =
                  cart.find((line) => line.product.id === product.id)?.quantity ??
                  0;
                return (
                  <article className="product-card" key={product.id}>
                    <div className={`product-art ${product.color}`}>
                      {product.tag && <span className="product-tag">{product.tag}</span>}
                      <span className="product-index">0{index + 1}</span>
                      <ProductArt id={product.id} />
                      <button
                        aria-label={`Adicionar ${product.name} à sacola`}
                        className={`quick-add ${inCart ? 'in-cart' : ''}`}
                        disabled={inCart >= product.stock}
                        onClick={() => addToCart(product)}
                        type="button"
                      >
                        {inCart ? <span>{inCart} na sacola</span> : <Icon name="plus" size={19} />}
                      </button>
                    </div>
                    <div className="product-details">
                      <div>
                        <p className="product-category">{product.category}</p>
                        <h3>{product.name}</h3>
                        <p className="product-subtitle">{product.subtitle}</p>
                      </div>
                      <strong>{money(product.price)}</strong>
                    </div>
                  </article>
                );
              })}
              {visibleProducts.length === 0 && (
                <div className="empty-search">
                  <Icon name="search" size={24} />
                  <p>Nenhum objeto por aqui.</p>
                  <span>Tente outro nome ou categoria.</span>
                </div>
              )}
            </div>
            <p className="catalog-footnote">
              * Produtos e disponibilidade são dados de demonstração, alinhados
              ao seed do backend.
            </p>
          </div>

          <aside className="cart-panel" id="sacola">
            <div className="cart-heading">
              <div>
                <p className="eyebrow">02 — seu loadout</p>
                <h2>A sacola <span>({itemCount})</span></h2>
              </div>
              <span className="cart-flower">✳</span>
            </div>

            {cart.length === 0 && !checkoutResult ? (
              <div className="cart-empty">
                <div className="empty-bag"><Icon name="bag" size={26} /></div>
                <p>Ainda está vazia.</p>
                <span>Escolha uma peça que combine com você.</span>
                <a href="#colecao">explorar a coleção <Icon name="arrow" size={15} /></a>
              </div>
            ) : null}

            {cart.length > 0 && (
              <>
                <div className="cart-items">
                  {cart.map(({ product, quantity }) => (
                    <div className="cart-line" key={product.id}>
                      <div className={`cart-thumb ${product.color}`}><ProductArt id={product.id} /></div>
                      <div className="cart-line-info">
                        <div className="cart-line-title">
                          <strong>{product.name}</strong>
                          <span>{money(product.price * quantity)}</span>
                        </div>
                        <small>{money(product.price)} cada</small>
                        <div className="quantity-control">
                          <button
                            aria-label={`Diminuir quantidade de ${product.name}`}
                            onClick={() => changeQuantity(product.id, -1)}
                            type="button"
                          ><Icon name="minus" size={13} /></button>
                          <span>{quantity}</span>
                          <button
                            aria-label={`Aumentar quantidade de ${product.name}`}
                            disabled={quantity >= product.stock}
                            onClick={() => changeQuantity(product.id, 1)}
                            type="button"
                          ><Icon name="plus" size={13} /></button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <label className="customer-field">
                  <span>Um nome para o pedido <small>(opcional)</small></span>
                  <input
                    autoComplete="name"
                    maxLength={80}
                    onChange={(event) => setCustomerName(event.target.value)}
                    placeholder="ex.: Marina"
                    value={customerName}
                  />
                </label>

                <label className="payment-method-field">
                  <span>Forma de pagamento <small>(demonstração)</small></span>
                  <select
                    aria-label="Forma de pagamento (demonstração)"
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      if (
                        value === 'cartao' ||
                        value === 'pix' ||
                        value === 'boleto'
                      )
                        setPaymentMethod(value);
                    }}
                    value={paymentMethod}
                  >
                    <option value="cartao">Cartão de crédito</option>
                    <option value="pix">Pix</option>
                    <option value="boleto">Boleto</option>
                  </select>
                  <small className="payment-method-note">
                    A forma escolhida é apenas visual; o backend atual simula
                    aprovação ou recusa.
                  </small>
                </label>

                <div className="checkout-options">
                  <label className="toggle-row">
                    <input
                      checked={demoMode}
                      onChange={(event) => setDemoMode(event.target.checked)}
                      type="checkbox"
                    />
                    <span className="toggle" />
                    <span>
                      <strong>Modo apresentação</strong>
                      <small>Simula o checkout sem o backend</small>
                    </span>
                  </label>
                  <label className="decline-option">
                    <input
                      checked={simulateDecline}
                      onChange={(event) => setSimulateDecline(event.target.checked)}
                      type="checkbox"
                    />
                    <span>Simular pagamento recusado</span>
                  </label>
                </div>

                <div className="cart-total">
                  <span>Total da seleção</span>
                  <strong>{money(total)}</strong>
                </div>
                <button
                  className="checkout-button"
                  disabled={isCheckingOut}
                  onClick={checkout}
                  type="button"
                >
                  {isCheckingOut
                    ? 'preparando seu pedido...'
                    : demoMode
                      ? 'simular pedido'
                      : 'finalizar pedido'}
                  {!isCheckingOut && <Icon name="arrow" size={17} />}
                </button>
                <p className="checkout-caption">
                  {demoMode
                    ? 'Nenhuma chamada é feita ao backend.'
                    : 'Checkout real pelo Gateway · POST /checkout'}
                </p>
              </>
            )}

            {checkoutResult && (
              <div className="order-result" role="status">
                <span className="result-icon"><Icon name="spark" size={22} /></span>
                <p className="eyebrow">
                  {demoMode ? 'simulação concluída' : 'checkout concluído'}
                </p>
                <h3>Pedido recebido!</h3>
                {checkoutResult.pedidoId && (
                  <p className="order-number">
                    pedido <strong>#{checkoutResult.pedidoId}</strong>
                  </p>
                )}
                <div className="result-row">
                  <span>Pagamento</span>
                  <strong className={checkoutResult.pagamentoSolicitado === 'recusado' ? 'declined' : 'approved'}>
                    {checkoutResult.pagamentoSolicitado === 'recusado' ? 'recusado' : 'aprovado'}
                  </strong>
                </div>
                <div className="result-row">
                  <span>Forma selecionada (simulação)</span>
                  <strong>{paymentMethodLabels[paymentMethod]}</strong>
                </div>
                <div className="result-row">
                  <span>Estado do pedido</span>
                  <strong>{trackedOrderStatus || checkoutResult.status || 'Aguardando pagamento'}</strong>
                </div>
                {checkoutResult.pagamentoSolicitado === 'recusado' && (
                  <p className="payment-declined-note">
                    O backend mantém este pedido aguardando pagamento e libera a
                    reserva de estoque. A recusa não é uma falha de conexão.
                  </p>
                )}
                {checkoutResult.total !== undefined && (
                  <div className="result-row">
                    <span>Total</span><strong>{money(checkoutResult.total)}</strong>
                  </div>
                )}
                <p className="async-note">
                  {demoMode
                    ? 'Na simulação, a atualização assíncrona e a notificação não são enviadas.'
                    : trackingMessage ||
                      (orderNotification
                        ? 'O pedido e sua notificação foram atualizados pelo Gateway.'
                        : 'O Gateway responde agora; estamos consultando o status e as notificações do pedido.')}
                </p>
                {!demoMode && trackedOrder && (
                  <div className="order-actions">
                    <button
                      className="order-details-button"
                      onClick={() => setOrderDetailsVisible(true)}
                      type="button"
                    >
                      ver detalhes do pedido
                    </button>
                    <button
                      className="order-refresh-button"
                      disabled={trackingActive}
                      onClick={refreshTrackedOrder}
                      type="button"
                    >
                      {trackingActive ? 'consultando…' : 'atualizar status'}
                    </button>
                  </div>
                )}
                <button
                  className="new-order"
                  onClick={() => {
                    setCheckoutResult(null);
                    setSimulateDecline(false);
                  }}
                  type="button"
                >
                  voltar à coleção <Icon name="arrow" size={16} />
                </button>
              </div>
            )}
          </aside>
        </section>

        <section className="story-band" id="sobre">
          <span className="story-mark">V.</span>
          <p>Jogue sério.<br /><em>Seja você.</em></p>
          <span className="story-caption">Não existe setup perfeito.<br />Existe o seu próximo movimento.</span>
          <span className="story-flower">✳</span>
        </section>
      </main>

      {checkoutError && (
        <div
          className="error-popup-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCheckoutError('');
          }}
        >
          <section
            aria-describedby="checkout-error-description"
            aria-labelledby="checkout-error-title"
            aria-modal="true"
            className="error-popup"
            role="alertdialog"
          >
            <button
              aria-label="Fechar aviso"
              className="error-popup-close"
              onClick={() => setCheckoutError('')}
              type="button"
            >
              <Icon name="close" size={18} />
            </button>
            <span className="error-popup-icon">!</span>
            <p className="eyebrow">um instante, por favor</p>
            <h2 id="checkout-error-title">Não foi possível concluir</h2>
            <p id="checkout-error-description">{checkoutError}</p>
            <div className="error-popup-actions">
              <button
                className="error-popup-secondary"
                onClick={() => setCheckoutError('')}
                type="button"
              >
                revisar sacola
              </button>
              <button
                className="error-popup-primary"
                onClick={() => {
                  setCheckoutError('');
                  void checkout();
                }}
                type="button"
              >
                tentar novamente <Icon name="arrow" size={16} />
              </button>
            </div>
          </section>
        </div>
      )}

      {notificationVisible && orderNotification && (
        <aside
          aria-live="polite"
          className="order-notification"
          role="status"
        >
          <button
            aria-label="Fechar notificação"
            className="notification-close"
            onClick={() => setNotificationVisible(false)}
            type="button"
          >
            <Icon name="close" size={16} />
          </button>
          <span className="notification-mark"><Icon name="spark" size={18} /></span>
          <div>
            <p className="eyebrow">novidade do pedido #{orderNotification.pedidoId}</p>
            <strong>{orderNotification.mensagem}</strong>
            <small>
              {new Intl.DateTimeFormat('pt-BR', {
                dateStyle: 'short',
                timeStyle: 'short',
              }).format(new Date(orderNotification.enviadoEm))}
              {' · '}canal {orderNotification.canal}
            </small>
          </div>
        </aside>
      )}

      {orderDetailsVisible && trackedOrder && (
        <div
          className="order-details-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget)
              setOrderDetailsVisible(false);
          }}
        >
          <section
            aria-describedby="order-details-description"
            aria-labelledby="order-details-title"
            aria-modal="true"
            className="order-details-dialog"
            role="dialog"
          >
            <button
              aria-label="Fechar detalhes do pedido"
              className="order-details-close"
              onClick={() => setOrderDetailsVisible(false)}
              type="button"
            >
              <Icon name="close" size={18} />
            </button>
            <p className="eyebrow">rastreio Vértice · #{trackedOrder.pedidoId}</p>
            <h2 id="order-details-title">Seu pedido, sem perder o sinal.</h2>
            <p id="order-details-description" className="order-details-intro">
              Estas informações vêm do Gateway e são atualizadas pelo serviço de
              Pedidos.
            </p>
            <div className="order-details-status">
              <span>Estado atual</span>
              <strong>{trackedOrderStatus || 'Consultando pedido…'}</strong>
            </div>
            {orderDetails?.itens?.length ? (
              <div className="order-details-items">
                <h3>Itens do pedido</h3>
                {orderDetails.itens.map((item) => (
                  <div className="order-details-line" key={item.produtoId}>
                    <span>
                      {item.quantidade} × {item.nome}
                    </span>
                    <strong>
                      {money(item.precoUnitario * item.quantidade)}
                    </strong>
                  </div>
                ))}
                {orderDetails.total !== undefined && (
                  <div className="order-details-total">
                    <span>Total confirmado pelo backend</span>
                    <strong>{money(orderDetails.total)}</strong>
                  </div>
                )}
              </div>
            ) : (
              <p className="order-details-loading">
                {trackingActive
                  ? 'Buscando os itens do pedido…'
                  : 'Os detalhes ainda não foram carregados. Atualize o status para tentar novamente.'}
              </p>
            )}
            {orderNotification && (
              <div className="order-details-notification">
                <span>Última notificação · {orderNotification.canal}</span>
                <p>{orderNotification.mensagem}</p>
              </div>
            )}
            {orderDetails?.atualizadoEm && (
              <p className="order-details-updated">
                Atualizado em{' '}
                {new Intl.DateTimeFormat('pt-BR', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }).format(new Date(orderDetails.atualizadoEm))}
              </p>
            )}
            <div className="order-details-actions">
              <button
                className="order-details-secondary"
                onClick={() => setOrderDetailsVisible(false)}
                type="button"
              >
                fechar
              </button>
              <button
                className="order-details-primary"
                disabled={trackingActive}
                onClick={refreshTrackedOrder}
                type="button"
              >
                {trackingActive ? 'consultando…' : 'atualizar agora'}
                <Icon name="arrow" size={16} />
              </button>
            </div>
          </section>
        </div>
      )}

      <footer className="site-footer">
        <a className="wordmark footer-wordmark" href="#inicio">VÉRTICE<span>_</span></a>
        <span>Equipamento em modo demonstração. Atitude sem simulação.</span>
        <a href="#inicio">voltar ao topo ↑</a>
      </footer>
    </div>
  );
}

export default App;
