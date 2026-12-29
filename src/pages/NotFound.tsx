import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Home, ArrowLeft } from 'lucide-react';

export default function NotFound() {
  const navigate = useNavigate();
  const [countdown, setCountdown] = useState(10);

  useEffect(() => {
    if (countdown <= 0) {
      navigate('/');
      return;
    }
    
    const timer = setInterval(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [countdown, navigate]);

  return (
    <div className="min-h-screen bg-bg-primary flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full glass p-10 rounded-[24px] text-center relative overflow-hidden">
        <div className="absolute -top-20 -left-20 w-40 h-40 bg-accent-primary/20 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-20 -right-20 w-40 h-40 bg-purple-500/20 rounded-full blur-3xl"></div>
        
        <h1 className="text-9xl font-black text-transparent bg-clip-text bg-gradient-to-br from-accent-primary to-purple-400 mb-2 animate-pulse">
          404
        </h1>
        
        <h2 className="text-2xl font-bold text-text-primary mb-4">Page Not Found</h2>
        <p className="text-text-secondary mb-8 leading-relaxed">
          The page you are looking for doesn't exist or has been moved. You will be redirected home in <span className="font-bold text-accent-primary">{countdown}</span> seconds.
        </p>
        
        <div className="flex flex-col gap-3">
          <button 
            onClick={() => navigate('/')}
            className="w-full py-3.5 px-4 bg-accent-primary hover:bg-accent-secondary text-white rounded-[16px] font-bold text-[15px] transition-all flex items-center justify-center gap-2"
          >
            <Home size={18} />
            Go to Homepage
          </button>
          
          <button 
            onClick={() => navigate(-1)}
            className="w-full py-3.5 px-4 bg-bg-tertiary hover:bg-bg-secondary text-text-primary rounded-[16px] font-bold text-[15px] transition-all flex items-center justify-center gap-2"
          >
            <ArrowLeft size={18} />
            Go Back
          </button>
        </div>
      </div>
    </div>
  );
}
