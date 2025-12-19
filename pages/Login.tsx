
import React, { useState } from 'react';
import { useCafe, TENANTS } from '../context/CafeContext';
import { Coffee, ArrowRight, Loader2, Mail, Lock, User, Store, ShieldCheck, AlertCircle, Wand2, CheckCircle2 } from 'lucide-react';
import { TenantId, UserRole } from '../types';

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
            
            // If the auth flow doesn't auto-login (depends on backend config), show success
            if (!isLoading) {
                 setIsLoginMode(true);
                 setSuccessMsg("Account created successfully! Please log in.");
                 setPassword(''); // Clear password for security
            }
        }
    } catch (err: any) {
        console.error(err);
        setError(err.message || "Authentication failed. Check credentials.");
    }
  };

  const handleDemoLogin = async () => {
      setEmail('demo@verve.com');
      setPassword('password');
      try {
          await login('demo@verve.com', 'password');
      } catch (err: any) {
          setError("Demo login failed: " + err.message);
      }
  };

  const toggleMode = () => {
      setIsLoginMode(!isLoginMode);
      setError('');
      setSuccessMsg('');
      // Reset form
      setEmail(''); setPassword(''); setName('');
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4 font-sans">
      <div className="bg-white w-full max-w-5xl rounded-3xl shadow-2xl overflow-hidden flex flex-col md:flex-row min-h-[650px] transition-all duration-300">
        
        {/* Left Side - Hero / Branding */}
        <div className="md:w-5/12 bg-gray-900 p-12 text-white flex flex-col justify-between relative overflow-hidden">
          {/* Animated Mesh Gradient Background */}
          <div className="absolute inset-0 opacity-40">
             <div className="absolute top-[-20%] left-[-20%] w-[80%] h-[80%] bg-indigo-600 rounded-full blur-[120px] animate-pulse"></div>
             <div className="absolute bottom-[-20%] right-[-20%] w-[80%] h-[80%] bg-purple-600 rounded-full blur-[120px] animate-pulse" style={{ animationDelay: '2s' }}></div>
          </div>
          
          <div className="relative z-10">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-8 shadow-2xl bg-white/10 backdrop-blur-md border border-white/10">
                <Coffee size={32} className="text-white" />
            </div>
            <h1 className="text-5xl font-black mb-6 tracking-tight leading-tight">Verve<br/><span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-purple-400">SaaS OS</span></h1>
            <p className="text-gray-300 text-lg leading-relaxed font-medium">
                The AI-Native operating system designed for high-volume hospitality businesses.
            </p>
            
            <div className="mt-12 space-y-5">
                <div className="flex items-center gap-4 text-gray-200">
                    <div className="p-2.5 bg-indigo-500/20 rounded-xl border border-indigo-500/30"><Store size={20} className="text-indigo-300" /></div>
                    <div>
                        <span className="block font-bold text-sm">Multi-Outlet Architecture</span>
                        <span className="block text-xs text-gray-400">Centralized control for chains & franchises</span>
                    </div>
                </div>
                <div className="flex items-center gap-4 text-gray-200">
                    <div className="p-2.5 bg-purple-500/20 rounded-xl border border-purple-500/30"><ShieldCheck size={20} className="text-purple-300" /></div>
                    <div>
                        <span className="block font-bold text-sm">Bank-Grade Security</span>
                        <span className="block text-xs text-gray-400">Granular permissions, audit trails & encryption</span>
                    </div>
                </div>
            </div>
          </div>

          <div className="relative z-10 flex justify-between items-end border-t border-white/10 pt-6 mt-8">
            <div className="text-xs text-gray-500 font-mono">
                v2.5.0 (Stable Release)<br/>
                © {new Date().getFullYear()} Verve Systems Inc.
            </div>
          </div>
        </div>

        {/* Right Side - Form */}
        <div className="md:w-7/12 p-8 md:p-16 flex flex-col justify-center bg-white relative">
            <div className="max-w-md mx-auto w-full">
                <div className="mb-10">
                    <h2 className="text-3xl font-bold text-gray-900 mb-2">{isLoginMode ? 'Welcome Back' : 'Start Your Trial'}</h2>
                    <p className="text-gray-500">
                        {isLoginMode ? 'Enter your credentials to access the workspace.' : 'Setup your modern cafe in less than 2 minutes.'}
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                    {/* Sign Up Extra Fields */}
                    {!isLoginMode && (
                        <div className="space-y-5 animate-slide-up">
                            <div className="relative group">
                                <User className="absolute left-4 top-3.5 text-gray-400 group-focus-within:text-indigo-500 transition-colors" size={20} />
                                <input 
                                    type="text" 
                                    placeholder="Full Name"
                                    value={name}
                                    onChange={e => setName(e.target.value)}
                                    className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white outline-none transition-all font-medium"
                                    required={!isLoginMode}
                                    autoComplete="name"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 mb-1.5 ml-1 uppercase tracking-wider">Workspace</label>
                                    <select 
                                        value={selectedTenant} 
                                        onChange={e => setSelectedTenant(e.target.value as TenantId)}
                                        className="w-full p-3.5 bg-gray-50 border border-gray-200 rounded-xl outline-none font-medium focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all appearance-none"
                                    >
                                        {TENANTS.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 mb-1.5 ml-1 uppercase tracking-wider">Role</label>
                                    <select 
                                        value={selectedRole} 
                                        onChange={e => setSelectedRole(e.target.value as UserRole)}
                                        className="w-full p-3.5 bg-gray-50 border border-gray-200 rounded-xl outline-none font-medium focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all appearance-none"
                                    >
                                        <option value="owner">Owner</option>
                                        <option value="counter">Counter</option>
                                        <option value="kitchen">Kitchen</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="relative group">
                        <Mail className="absolute left-4 top-3.5 text-gray-400 group-focus-within:text-indigo-500 transition-colors" size={20} />
                        <input 
                            type="email" 
                            placeholder="Email Address"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white outline-none transition-all font-medium"
                            required
                            autoComplete="username"
                        />
                    </div>
                    
                    <div className="relative group">
                        <Lock className="absolute left-4 top-3.5 text-gray-400 group-focus-within:text-indigo-500 transition-colors" size={20} />
                        <input 
                            type="password" 
                            placeholder="Password"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white outline-none transition-all font-medium"
                            required
                            autoComplete={isLoginMode ? "current-password" : "new-password"}
                        />
                    </div>

                    {isLoginMode && (
                        <div className="flex justify-end">
                            <button type="button" className="text-sm font-bold text-indigo-600 hover:text-indigo-800 transition-colors" onClick={() => alert("Contact your system administrator.")}>
                                Forgot Password?
                            </button>
                        </div>
                    )}

                    {error && (
                        <div className="bg-red-50 text-red-600 text-sm font-bold p-4 rounded-xl flex items-start gap-3 animate-fade-in border border-red-100">
                            <AlertCircle size={18} className="shrink-0 mt-0.5" />
                            <span>{error}</span>
                        </div>
                    )}

                    {successMsg && (
                        <div className="bg-green-50 text-green-700 text-sm font-bold p-4 rounded-xl flex items-start gap-3 animate-fade-in border border-green-100">
                            <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                            <span>{successMsg}</span>
                        </div>
                    )}

                    <button 
                        type="submit" 
                        disabled={isLoading}
                        className="w-full bg-gray-900 text-white py-4 rounded-xl font-bold text-lg hover:bg-black transition-all flex items-center justify-center gap-3 group disabled:opacity-70 disabled:cursor-not-allowed shadow-xl shadow-gray-200 mt-2"
                    >
                        {isLoading ? <Loader2 size={24} className="animate-spin" /> : (
                            <>
                                {isLoginMode ? 'Sign In' : 'Create Account'} 
                                <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                            </>
                        )}
                    </button>
                </form>

                <div className="mt-8 pt-8 border-t border-gray-100 text-center space-y-6">
                    {/* Demo Shortcut */}
                    {isLoginMode && (
                        <button 
                            onClick={handleDemoLogin} 
                            className="w-full py-3 bg-gradient-to-r from-indigo-50 to-purple-50 text-indigo-700 rounded-xl text-sm font-bold hover:from-indigo-100 hover:to-purple-100 transition-all flex items-center justify-center gap-2 border border-indigo-100 dashed"
                        >
                            <Wand2 size={16} /> Instant Demo Login
                        </button>
                    )}

                    <p className="text-sm text-gray-500 font-medium">
                        {isLoginMode ? "Don't have an account?" : "Already have an account?"}
                        <button 
                            onClick={toggleMode} 
                            className="ml-2 font-bold text-indigo-600 hover:text-indigo-800 transition-colors hover:underline"
                        >
                            {isLoginMode ? "Sign Up" : "Log In"}
                        </button>
                    </p>
                </div>
            </div>
        </div>
      </div>
    </div>
  );
};
