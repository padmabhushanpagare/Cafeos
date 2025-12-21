
import React, { useState } from 'react';
import { useCafe, TENANTS } from '../context/CafeContext.tsx';
import { Coffee, ArrowRight, Loader2, Mail, Lock, User, Store, ShieldCheck, AlertCircle, Wand2, CheckCircle2, Leaf, Flame, Command } from 'lucide-react';
import { TenantId, UserRole } from '../types.ts';

export const Login: React.FC = () => {
  const { login, signup, isLoading } = useCafe();
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  
  // Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [selectedTenant, setSelectedTenant] = useState<TenantId>('buzz');
  const [selectedRole, setSelectedRole] = useState<UserRole>('owner');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!email || !password) {
        setError("Please fill in all required fields.");
        return;
    }

    try {
        if (isLoginMode) {
            await login(email, password);
        } else {
            if (!name) { setError("Name is required for sign up."); return; }
            await signup({ email, password, name, tenantId: selectedTenant, role: selectedRole });
            setIsLoginMode(true);
            setSuccessMsg("Account created! Please verify your email via the link sent to your inbox before logging in.");
            setPassword('');
        }
    } catch (err: any) {
        console.error(err);
        let msg = err.message || "Authentication failed.";
        if (msg.includes("Email not confirmed")) msg = "Email not verified. Please check your inbox.";
        else if (msg.includes("Invalid login credentials")) msg = "Invalid email or password.";
        setError(msg);
    }
  };

  const handleDemoLogin = async (tenant: 'buzz' | 'hnt') => {
      const demoEmail = tenant === 'hnt' ? 'hnt@verve.com' : 'demo@verve.com';
      setEmail(demoEmail);
      setPassword('password');
      try {
          await login(demoEmail, 'password');
      } catch (err: any) {
          setError("Demo login failed: " + err.message);
      }
  };

  const toggleMode = () => {
      setIsLoginMode(!isLoginMode);
      setError('');
      setSuccessMsg('');
      setEmail(''); setPassword(''); setName('');
  }

  return (
    <div className="min-h-[100dvh] bg-[#0a0a0a] flex items-center justify-center lg:p-4 font-sans text-gray-100">
      <div className="w-full max-w-6xl lg:h-[800px] min-h-[100dvh] lg:min-h-0 bg-black lg:rounded-[40px] shadow-2xl overflow-hidden flex flex-col lg:flex-row relative border border-white/10">
        
        {/* LEFT PANEL - BRANDING (Hidden on Mobile) */}
        <div className="w-1/2 relative hidden lg:flex flex-col justify-between p-16 overflow-hidden bg-black">
            {/* Ambient Background */}
            <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-br from-indigo-900/40 via-black to-purple-900/20 z-0"></div>
            <div className="absolute -top-[20%] -left-[10%] w-[600px] h-[600px] bg-indigo-600/30 rounded-full blur-[120px] animate-pulse"></div>
            <div className="absolute -bottom-[20%] -right-[10%] w-[500px] h-[500px] bg-purple-600/20 rounded-full blur-[100px] animate-pulse delay-1000"></div>

            <div className="relative z-10">
                <div className="flex items-center gap-3 mb-8">
                    <div className="w-10 h-10 bg-white text-black rounded-xl flex items-center justify-center font-bold">
                        <Command size={20} />
                    </div>
                    <span className="font-bold tracking-wider text-sm opacity-70">VERVE SYSTEMS</span>
                </div>
                
                <h1 className="text-6xl font-medium leading-tight tracking-tight mb-6">
                    The <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-purple-400">future</span> of<br/> 
                    hospitality.
                </h1>
                <p className="text-xl text-gray-400 max-w-md font-light leading-relaxed">
                    An AI-native operating system designed to automate your cafe's entire workflow.
                </p>
            </div>

            <div className="relative z-10 grid grid-cols-2 gap-6">
                <div className="bg-white/5 backdrop-blur-md border border-white/10 p-6 rounded-2xl">
                    <div className="w-10 h-10 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center mb-4"><Wand2 size={20} /></div>
                    <h3 className="font-bold mb-1">AI Manager</h3>
                    <p className="text-xs text-gray-400">Automated inventory & staff management.</p>
                </div>
                <div className="bg-white/5 backdrop-blur-md border border-white/10 p-6 rounded-2xl">
                    <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mb-4"><ShieldCheck size={20} /></div>
                    <h3 className="font-bold mb-1">Cloud Sync</h3>
                    <p className="text-xs text-gray-400">Real-time data across all devices.</p>
                </div>
            </div>
        </div>

        {/* RIGHT PANEL - LOGIN FORM */}
        <div className="w-full lg:w-1/2 bg-white text-gray-900 flex flex-col justify-center p-8 md:p-20 relative flex-1 h-full">
            <div className="max-w-md mx-auto w-full relative z-10">
                <div className="mb-10 text-center lg:text-left">
                    <h2 className="text-4xl font-black mb-3 tracking-tight">{isLoginMode ? 'Welcome Back' : 'Get Started'}</h2>
                    <p className="text-gray-500 font-medium">
                        {isLoginMode ? 'Please enter your details.' : 'Create your workspace in seconds.'}
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                    {!isLoginMode && (
                        <div className="space-y-5 animate-slide-up">
                            <div className="relative group">
                                <User className="absolute left-4 top-4 text-gray-400 group-focus-within:text-indigo-600 transition-colors" size={20} />
                                <input type="text" placeholder="Full Name" value={name} onChange={e => setName(e.target.value)} className="w-full pl-12 pr-4 py-4 bg-gray-50 border-2 border-transparent focus:border-indigo-100 rounded-2xl focus:bg-white outline-none transition-all font-bold text-gray-900 placeholder:font-medium placeholder:text-gray-400" required={!isLoginMode} />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-black text-gray-400 mb-2 uppercase tracking-widest ml-1">Workspace</label>
                                    <select value={selectedTenant} onChange={e => setSelectedTenant(e.target.value as TenantId)} className="w-full p-4 bg-gray-50 border-2 border-transparent rounded-2xl outline-none font-bold focus:bg-white focus:border-indigo-100 transition-all appearance-none text-gray-900">
                                        {TENANTS.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-black text-gray-400 mb-2 uppercase tracking-widest ml-1">Role</label>
                                    <select value={selectedRole} onChange={e => setSelectedRole(e.target.value as UserRole)} className="w-full p-4 bg-gray-50 border-2 border-transparent rounded-2xl outline-none font-bold focus:bg-white focus:border-indigo-100 transition-all appearance-none text-gray-900">
                                        <option value="owner">Owner</option>
                                        <option value="counter">Counter</option>
                                        <option value="kitchen">Kitchen</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="relative group">
                        <Mail className="absolute left-4 top-4 text-gray-400 group-focus-within:text-indigo-600 transition-colors" size={20} />
                        <input type="email" placeholder="Email Address" value={email} onChange={e => setEmail(e.target.value)} className="w-full pl-12 pr-4 py-4 bg-gray-50 border-2 border-transparent focus:border-indigo-100 rounded-2xl focus:bg-white outline-none transition-all font-bold text-gray-900 placeholder:font-medium placeholder:text-gray-400" required />
                    </div>
                    
                    <div className="relative group">
                        <Lock className="absolute left-4 top-4 text-gray-400 group-focus-within:text-indigo-600 transition-colors" size={20} />
                        <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} className="w-full pl-12 pr-4 py-4 bg-gray-50 border-2 border-transparent focus:border-indigo-100 rounded-2xl focus:bg-white outline-none transition-all font-bold text-gray-900 placeholder:font-medium placeholder:text-gray-400" required />
                    </div>

                    {error && <div className="bg-red-50 text-red-600 text-sm font-bold p-4 rounded-xl flex items-center gap-3 animate-fade-in border border-red-100"><AlertCircle size={18} /><span>{error}</span></div>}
                    {successMsg && <div className="bg-green-50 text-green-700 text-sm font-bold p-4 rounded-xl flex items-center gap-3 animate-fade-in border border-green-100"><CheckCircle2 size={18} /><span>{successMsg}</span></div>}

                    <button type="submit" disabled={isLoading} className="w-full bg-black text-white py-4 rounded-2xl font-bold text-lg hover:bg-gray-900 transition-all flex items-center justify-center gap-3 group shadow-xl shadow-gray-200 mt-4 active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed">
                        {isLoading ? <Loader2 size={24} className="animate-spin" /> : <>{isLoginMode ? 'Sign In' : 'Create Account'} <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" /></>}
                    </button>
                </form>

                <div className="mt-10 pt-8 border-t border-gray-100">
                    {isLoginMode && (
                        <div>
                            <p className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4 text-center">Instant Demo Access</p>
                            <div className="grid grid-cols-2 gap-4">
                                <button onClick={() => handleDemoLogin('buzz')} className="py-3 bg-orange-50 text-orange-700 rounded-xl text-xs font-bold hover:bg-orange-100 transition-all flex items-center justify-center gap-2 group"><span className="w-6 h-6 bg-white rounded-full flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform"><Flame size={12} className="fill-orange-500 text-orange-500" /></span> Buzz Café</button>
                                <button onClick={() => handleDemoLogin('hnt')} className="py-3 bg-emerald-50 text-emerald-700 rounded-xl text-xs font-bold hover:bg-emerald-100 transition-all flex items-center justify-center gap-2 group"><span className="w-6 h-6 bg-white rounded-full flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform"><Leaf size={12} className="fill-emerald-500 text-emerald-500" /></span> HnT Cafe</button>
                            </div>
                        </div>
                    )}
                    <p className="text-sm text-gray-500 font-medium text-center mt-6">
                        {isLoginMode ? "New here?" : "Already have an account?"}
                        <button onClick={toggleMode} className="ml-2 font-black text-black hover:underline transition-all">{isLoginMode ? "Create Account" : "Log In"}</button>
                    </p>
                </div>
            </div>
        </div>
      </div>
    </div>
  );
};
