
import React, { useState } from 'react';
import { useCafe } from '../context/CafeContext.tsx';
import { ArrowRight, Loader2, Mail, Lock, User, ShieldCheck, AlertCircle, Wand2, CheckCircle2, Command, Coffee, RefreshCw, LogOut, Trash2, UserCircle, Wrench } from 'lucide-react';
import { UserRole } from '../types.ts';

export const Login: React.FC = () => {
  const { login, signup, isLoading, setupError, logout, hardReset } = useCafe();
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [verificationSent, setVerificationSent] = useState(false);
  const [isFixing, setIsFixing] = useState(false);
  
  // Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [workspaceName, setWorkspaceName] = useState(''); 
  const [role, setRole] = useState<UserRole>('owner');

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
            
            // SECURITY: Call signup which returns Auth Response
            const data = await signup({ 
                email, 
                password, 
                name,
                workspaceName: workspaceName || undefined,
                role
            });
            
            // Check for pending verification (User exists, Session is null)
            if (data?.user && !data?.session) {
                setVerificationSent(true);
                setSuccessMsg(""); 
            } else if (data?.user && data?.session) {
                // Auto-login (Should trigger context update)
                // If we are here, context should eventually detect session and redirect
            } else {
                // Should not happen if successful, but handle edge case
                setIsLoginMode(true);
                setSuccessMsg("Account created! Please log in.");
                setPassword('');
            }
        }
    } catch (err: any) {
        console.error(err);
        let msg = err.message || "Authentication failed.";
        if (msg.includes("Email not confirmed")) msg = "Email not verified. Please check your inbox.";
        else if (msg.includes("Invalid login credentials")) msg = "Invalid email or password.";
        setError(msg);
    }
  };

  const toggleMode = () => {
      setIsLoginMode(!isLoginMode);
      setError('');
      setSuccessMsg('');
      setEmail(''); setPassword(''); setName('');
      setVerificationSent(false);
      setRole('owner');
  }

  // --- VERIFICATION SENT UI ---
  if (verificationSent) {
      return (
          <div className="min-h-[100dvh] bg-[#0a0a0a] flex items-center justify-center p-4 font-sans text-gray-100">
              <div className="bg-white rounded-3xl p-8 max-w-md w-full text-center shadow-2xl animate-fade-in relative border border-gray-100">
                  <div className="w-20 h-20 bg-indigo-50 rounded-full flex items-center justify-center mx-auto mb-6 border border-indigo-100">
                      <Mail size={32} className="text-indigo-600" />
                  </div>
                  <h2 className="text-2xl font-black text-gray-900 mb-2">Check your inbox</h2>
                  <p className="text-gray-500 mb-8 leading-relaxed text-sm font-medium">
                      We have sent a verification link to <span className="font-bold text-gray-900">{email}</span>. Please click the link to activate your account.
                  </p>
                  <button 
                      onClick={() => { setVerificationSent(false); setIsLoginMode(true); }}
                      className="w-full py-3 bg-gray-900 text-white rounded-xl font-bold hover:bg-black transition-colors shadow-lg"
                  >
                      Back to Login
                  </button>
              </div>
          </div>
      );
  }

  // --- SETUP ERROR UI ---
  if (setupError) {
      return (
          <div className="min-h-[100dvh] bg-[#0a0a0a] flex items-center justify-center p-4 font-sans text-gray-100">
              <div className="bg-white rounded-3xl p-8 max-w-md w-full text-center shadow-2xl animate-fade-in relative border border-red-100">
                  <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-6 border border-red-100">
                      <AlertCircle size={32} className="text-red-600" />
                  </div>
                  <h2 className="text-2xl font-black text-gray-900 mb-2">Setup Incomplete</h2>
                  <p className="text-red-600 mb-6 leading-relaxed text-sm font-medium bg-red-50 p-4 rounded-xl">
                      {setupError}
                  </p>
                  <div className="flex flex-col gap-3">
                      <button 
                          onClick={() => window.location.reload()}
                          className="w-full py-3 bg-gray-900 text-white rounded-xl font-bold hover:bg-black transition-colors shadow-lg flex items-center justify-center gap-2"
                      >
                          <RefreshCw size={18} /> Retry Connection
                      </button>
                      
                      <button 
                          onClick={() => {
                              setIsFixing(true);
                              window.location.reload(); 
                          }}
                          disabled={isFixing}
                          className="w-full py-3 bg-blue-50 text-blue-700 border border-blue-100 rounded-xl font-bold hover:bg-blue-100 transition-colors flex items-center justify-center gap-2"
                      >
                          {isFixing ? <Loader2 className="animate-spin" size={18} /> : <Wrench size={18} />} Attempt Auto-Repair
                      </button>

                      <button 
                          onClick={async () => { await logout(); }}
                          className="w-full py-3 bg-white text-gray-600 border border-gray-200 rounded-xl font-bold hover:bg-gray-50 transition-colors flex items-center justify-center gap-2"
                      >
                          <LogOut size={18} /> Sign Out
                      </button>
                      <button 
                          onClick={() => hardReset()}
                          className="w-full py-3 bg-red-50 text-red-600 border border-red-100 rounded-xl font-bold hover:bg-red-100 transition-colors flex items-center justify-center gap-2 mt-2"
                      >
                          <Trash2 size={18} /> Hard Reset App
                      </button>
                  </div>
                  <p className="text-[10px] text-gray-400 mt-4">
                      Tip: Ensure you have run the `supabase_schema.sql` script in your Supabase Dashboard SQL Editor.
                  </p>
              </div>
          </div>
      );
  }

  return (
    <div className="min-h-[100dvh] bg-[#0a0a0a] flex items-center justify-center lg:p-4 font-sans text-gray-100">
      <div className="w-full max-w-6xl lg:h-[800px] min-h-[100dvh] lg:min-h-0 bg-black lg:rounded-[40px] shadow-2xl overflow-hidden flex flex-col lg:flex-row relative border border-white/10">
        
        {/* LEFT PANEL - BRANDING */}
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
                            <div className="relative group">
                                <Coffee className="absolute left-4 top-4 text-gray-400 group-focus-within:text-indigo-600 transition-colors" size={20} />
                                <input 
                                    type="text" 
                                    placeholder="Workspace Name (Optional)" 
                                    value={workspaceName} 
                                    onChange={e => setWorkspaceName(e.target.value)} 
                                    className="w-full pl-12 pr-4 py-4 bg-gray-50 border-2 border-transparent focus:border-indigo-100 rounded-2xl focus:bg-white outline-none transition-all font-bold text-gray-900 placeholder:font-medium placeholder:text-gray-400" 
                                />
                            </div>
                            <div className="relative group">
                                <UserCircle className="absolute left-4 top-4 text-gray-400 group-focus-within:text-indigo-600 transition-colors" size={20} />
                                <select 
                                    value={role} 
                                    onChange={e => setRole(e.target.value as UserRole)}
                                    className="w-full pl-12 pr-4 py-4 bg-gray-50 border-2 border-transparent focus:border-indigo-100 rounded-2xl focus:bg-white outline-none transition-all font-bold text-gray-900 appearance-none cursor-pointer"
                                >
                                    <option value="owner">Owner (Full Access)</option>
                                    <option value="manager">Manager</option>
                                    <option value="staff">Staff (POS & Tables)</option>
                                    <option value="kitchen">Kitchen (KDS Only)</option>
                                    <option value="counter">Counter (POS Only)</option>
                                </select>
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
                    <p className="text-sm text-gray-500 font-medium text-center">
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
