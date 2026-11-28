import { useEffect, useState } from "react";
import { BrowserRouter, Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { BrowserProvider, formatEther } from "ethers";
import { motion } from "framer-motion";
import {
  ArrowRight, Camera, CheckCircle2, ChevronRight, CircleDollarSign,
  Clock3, ImagePlus, LoaderCircle, Search, ShieldCheck, Trophy, Wallet, Zap
} from "lucide-react";
import "./App.css";

declare global {
  interface Window {
    ethereum?: any;
  }
}

type Challenge = {
  id: number;
  title: string;
  category: string;
  description: string;
  reward: number;
  expiresAt: string;
  creator: string;
  status: string;
};

const API = import.meta.env.VITE_API_URL || "http://localhost:8001";

const categoryImages: Record<string, string> = {
  bottle: "linear-gradient(135deg, #193b50, #101827)",
  cup: "linear-gradient(135deg, #50351f, #151c2c)",
  laptop: "linear-gradient(135deg, #4b3f72, #151c2c)",
  "potted plant": "linear-gradient(135deg, #1f4a3a, #151c2c)",
  book: "linear-gradient(135deg, #604b32, #151c2c)",
};

function Logo() {
  return (
    <Link className="logo" to="/">
      <span className="logo-mark"><Camera size={18} /><Zap size={11} /></span>
      <span>Snap<span>Bounty</span></span>
    </Link>
  );
}

function useWallet() {
  const [address, setAddress] = useState("");
  const [balance, setBalance] = useState("");
  const [chainId, setChainId] = useState<number>();

  async function connect() {
    if (!window.ethereum) {
      alert("Install Core Wallet or MetaMask to continue.");
      return;
    }
    const provider = new BrowserProvider(window.ethereum);
    const accounts = await provider.send("eth_requestAccounts", []);
    const network = await provider.getNetwork();
    setAddress(accounts[0]);
    setChainId(Number(network.chainId));
    setBalance(formatEther(await provider.getBalance(accounts[0])));
  }

  useEffect(() => {
    if (!window.ethereum) return;
    const handleAccounts = (accounts: string[]) => setAddress(accounts[0] || "");
    const handleChain = (value: string) => setChainId(parseInt(value, 16));
    window.ethereum.on?.("accountsChanged", handleAccounts);
    window.ethereum.on?.("chainChanged", handleChain);
  }, []);

  return { address, balance, chainId, connect };
}

function Layout({ wallet }: { wallet: ReturnType<typeof useWallet> }) {
  const shortAddress = wallet.address ? `${wallet.address.slice(0, 6)}...${wallet.address.slice(-4)}` : "";
  return (
    <header className="nav">
      <Logo />
      <nav>
        <Link to="/challenges">Explore</Link>
        <Link to="/#how">How it works</Link>
        <Link to="/create">Create challenge</Link>
        <Link to="/rewards">My rewards</Link>
      </nav>
      <button className="wallet-button" onClick={wallet.connect}>
        <Wallet size={17} />
        {shortAddress || "Connect wallet"}
      </button>
    </header>
  );
}

function Landing() {
  const navigate = useNavigate();
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  useEffect(() => {
    fetch(`${API}/api/challenges`).then(r => r.json()).then(d => setChallenges(d.challenges || [])).catch(() => setChallenges([]));
  }, []);

  return (
    <main>
      <section className="hero">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="hero-copy">
          <div className="testnet-pill"><span /> TESTNET DEMO</div>
          <h1>Turn Your Camera<br />Into <em>Cash.</em></h1>
          <p>Complete real-world challenges, let AI verify your work, and earn blockchain-powered rewards.</p>
          <div className="hero-actions">
            <button className="primary" onClick={() => navigate("/challenges")}>Start earning <ArrowRight size={18} /></button>
            <button className="secondary" onClick={() => navigate("/create")}>Post a challenge</button>
          </div>
          <div className="trust-row">
            <span><ShieldCheck size={15} /> Built on Avalanche</span>
            <span><Zap size={15} /> AI-powered</span>
            <span><CircleDollarSign size={15} /> Transparent rewards</span>
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="hero-visual">
          <div className="scan-card">
            <div className="camera-preview">
              <div className="bottle" />
              <div className="scan-box"><span /><span /><span /><span /></div>
              <div className="scan-line" />
            </div>
            <div className="verification"><CheckCircle2 size={18} /> Bottle detected <b>94%</b></div>
          </div>
          <div className="reward-float"><span>Reward earned</span><strong>+0.08 AVAX</strong></div>
        </motion.div>
      </section>

      <section className="featured">
        <div className="section-heading"><div><span>LIVE MARKETPLACE</span><h2>Featured challenges</h2></div><Link to="/challenges">View all <ChevronRight size={16} /></Link></div>
        <div className="challenge-grid">
          {challenges.slice(0, 3).map((challenge) => (
            <ChallengeCard key={challenge.id} challenge={challenge} />
          ))}
        </div>
      </section>

      <section className="how" id="how">
        <span className="eyebrow">SIMPLE BY DESIGN</span>
        <h2>Three steps. One reward.</h2>
        <div className="steps">
          {[["01", "Find a challenge", "Browse funded photo tasks and pick one that fits."], ["02", "Snap and verify", "Upload a photo and let the AI inspect it."], ["03", "Claim and withdraw", "The smart contract sends 80% to you and 20% to the platform."]].map(([n, title, text]) => (
            <motion.div whileHover={{ y: -6 }} className="step" key={n}><b>{n}</b><h3>{title}</h3><p>{text}</p></motion.div>
          ))}
        </div>
      </section>
    </main>
  );
}

function ChallengeCard({ challenge }: { challenge: Challenge }) {
  const navigate = useNavigate();
  return (
    <motion.article whileHover={{ y: -6 }} className="challenge-card">
      <div className="challenge-art" style={{ background: categoryImages[challenge.category] || categoryImages.bottle }}>
        <span className="preview-badge">PREVIEW</span>
        {challenge.category === "bottle" ? <div className="card-bottle" /> : <Camera size={38} />}
        <div className="art-glow" />
      </div>
      <div className="challenge-body">
        <div className="category-line"><span>{challenge.category}</span><span><Clock3 size={13} /> 30 days</span></div>
        <h3>{challenge.title}</h3>
        <p>{challenge.description}</p>
        <div className="reward-line"><div><small>Reward</small><strong>{(challenge.reward * 0.8).toFixed(2)} AVAX</strong></div><button onClick={() => navigate(`/challenge/${challenge.id}`)}>Start <ArrowRight size={15} /></button></div>
      </div>
    </motion.article>
  );
}

function Challenges() {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [search, setSearch] = useState("");
  useEffect(() => {
    fetch(`${API}/api/challenges`).then(r => r.json()).then(d => setChallenges(d.challenges || [])).catch(() => setChallenges([]));
  }, []);
  const filtered = challenges.filter(c => `${c.title} ${c.category}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <main className="page">
      <div className="page-heading"><div><span>MARKETPLACE</span><h1>Explore challenges</h1></div><div className="search-box"><Search size={17} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search challenges" /></div></div>
      <div className="challenge-grid">{filtered.map((c) => <ChallengeCard challenge={c} key={c.id} />)}</div>
    </main>
  );
}

function CreateChallenge({ wallet }: { wallet: ReturnType<typeof useWallet> }) {
  const [amount, setAmount] = useState("0.10");
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("bottle");
  const participantReward = Number(amount || 0) * 0.8;
  const commission = Number(amount || 0) * 0.2;

  async function create() {
    if (!wallet.address) return alert("Connect a wallet first.");
    if (wallet.chainId !== 43113 && wallet.chainId !== 31337) return alert("Switch to Avalanche Fuji Testnet.");
    alert("Challenge creation requires a deployed contract. Configure VITE_CONTRACT_ADDRESS and connect the funded wallet.");
  }

  return (
    <main className="page split-page">
      <div className="form-panel">
        <span className="eyebrow">CREATE CHALLENGE</span>
        <h1>Fund a photo bounty</h1>
        <label>Challenge title<input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Bottle Hunt" /></label>
        <label>Description<textarea placeholder="Describe what participants should photograph..." /></label>
        <label>Target object<select value={target} onChange={e => setTarget(e.target.value)}><option>bottle</option><option>cup</option><option>laptop</option><option>potted plant</option><option>book</option></select></label>
        <label>Total reward (test AVAX)<input type="number" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <label>Expiration<input type="datetime-local" /></label>
        <button className="primary wide" onClick={create}>Fund & publish <ArrowRight size={18} /></button>
      </div>
      <aside className="breakdown">
        <span>PAYMENT BREAKDOWN</span>
        <div><small>Total deposit</small><strong>{Number(amount || 0).toFixed(2)} AVAX</strong></div>
        <hr />
        <div><small>Participant reward · 80%</small><strong>{participantReward.toFixed(2)} AVAX</strong></div>
        <div><small>SnapBounty commission · 20%</small><strong>{commission.toFixed(2)} AVAX</strong></div>
        <p>Gas fees are additional. All amounts use Fuji test AVAX.</p>
      </aside>
    </main>
  );
}

function ChallengeDetail({ wallet }: { wallet: ReturnType<typeof useWallet> }) {
  const { id } = useParams();
  const [challenge, setChallenge] = useState<Challenge>();
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<any>();

  useEffect(() => {
    fetch(`${API}/api/challenges/${id}`).then(r => r.json()).then(setChallenge).catch(() => setChallenge({ id: 1, title: "Bottle Hunt", category: "bottle", description: "Photograph a visible water bottle.", reward: 0.1, expiresAt: "", creator: "", status: "Preview" }));
  }, [id]);

  function selectFile(selected?: File) {
    if (!selected) return;
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
  }

  async function verify() {
    if (!wallet.address) return alert("Connect your wallet first.");
    if (!file) return alert("Choose a photograph.");
    setRunning(true);
    setResult(null);
    const form = new FormData();
    form.append("file", file);
    form.append("challengeId", String(id));
    form.append("participant", wallet.address);
    form.append("target", challenge?.category || "bottle");
    try {
      const response = await fetch(`${API}/api/verify-image?challengeId=${id}&participant=${wallet.address}&target=${challenge?.category || "bottle"}`, { method: "POST", body: form });
      const data = await response.json();
      setResult(response.ok ? data : { status: "rejected", reason: data.detail || "Verification failed" });
    } catch {
      setResult({ status: "rejected", reason: "Backend is unavailable. Start the FastAPI server on port 8000." });
    } finally {
      setRunning(false);
    }
  }

  return (
    <main className="page detail-page">
      <div className="detail-main">
        <span className="eyebrow">CHALLENGE #{id}</span>
        <h1>{challenge?.title}</h1>
        <p className="detail-description">{challenge?.description}</p>
        <div className="upload-zone" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); selectFile(e.dataTransfer.files[0]); }}>
          {preview ? <img src={preview} alt="Submission preview" /> : <><div className="upload-icon"><ImagePlus size={28} /></div><h3>Upload a photograph</h3><p>Drag and drop or choose a file</p><label className="secondary file-label"><Camera size={16} /> Choose image<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={e => selectFile(e.target.files?.[0])} /></label></>}
        </div>
        {preview && <button className="replace-button" onClick={() => { setPreview(""); setFile(undefined); setResult(null); }}>Replace image</button>}
      </div>
      <aside className="detail-sidebar">
        <div className="reward-card"><small>AVAILABLE REWARD</small><strong>{challenge ? (challenge.reward * 0.8).toFixed(2) : "0.08"} AVAX</strong></div>
        <div className="detail-facts"><div><span>Target</span><b>{challenge?.category}</b></div><div><span>Status</span><b className="warning">Preview</b></div></div>
        <button className="primary wide" disabled={running} onClick={verify}>{running ? <><LoaderCircle className="spin" size={18} /> Verifying...</> : <>Submit for AI verification <ArrowRight size={18} /></>}</button>
        {result && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`result ${result.status}`}>
          <b>{result.status === "approved" ? "Verified" : result.status === "review" ? "Review required" : "Not verified"}</b>
          <p>{result.reason}</p>
          {result.detected_objects?.length > 0 && <div className="detections">{result.detected_objects.map((d: any, i: number) => <span key={i}>{d.category} · {(d.confidence * 100).toFixed(1)}%</span>)}</div>}
          {result.approval && <button className="primary wide">Claim reward</button>}
        </motion.div>}
      </aside>
    </main>
  );
}

function Rewards() {
  return (
    <main className="page">
      <div className="page-heading"><div><span>MY DASHBOARD</span><h1>Rewards</h1></div></div>
      <div className="stats-grid"><div><small>Completed challenges</small><strong>0</strong></div><div><small>Total earned</small><strong>0.00 AVAX</strong></div><div><small>Withdrawable</small><strong>0.00 AVAX</strong></div></div>
      <div className="empty-state"><Trophy size={34} /><h2>No rewards yet</h2><p>Complete a funded challenge to earn test AVAX.</p></div>
    </main>
  );
}

function Revenue() {
  const [monthly, setMonthly] = useState(100000);
  const [price, setPrice] = useState(5);
  const monthlyRevenue = monthly * price * 0.2;
  return (
    <main className="page">
      <div className="page-heading"><div><span>BUSINESS MODEL</span><h1>Revenue calculator</h1></div></div>
      <div className="calculator"><label>Monthly completed challenges<input type="number" value={monthly} onChange={e => setMonthly(Number(e.target.value))} /></label><label>Average challenge price (USD)<input type="number" value={price} onChange={e => setPrice(Number(e.target.value))} /></label><div><small>Hypothetical monthly revenue</small><strong>${monthlyRevenue.toLocaleString()}</strong><p>Annualized: ${(monthlyRevenue * 12).toLocaleString()}</p></div></div>
    </main>
  );
}

export default function App() {
  const wallet = useWallet();
  return (
    <BrowserRouter>
      <div className="app">
        <Layout wallet={wallet} />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/challenges" element={<Challenges />} />
          <Route path="/challenge/:id" element={<ChallengeDetail wallet={wallet} />} />
          <Route path="/create" element={<CreateChallenge wallet={wallet} />} />
          <Route path="/rewards" element={<Rewards />} />
          <Route path="/revenue" element={<Revenue />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
