import { DebtManager } from "@/components/debt-flow/debt-flow-client";

export default function Home() {
  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* Gentle eye-friendly gradient background */}
      <div className="absolute inset-0 bg-gradient-to-br from-slate-50 via-blue-50 to-green-50 dark:from-gray-900 dark:via-slate-900/20 dark:to-emerald-900/20"></div>
      
      {/* Soft animated background elements */}
      <div className="absolute inset-0">
        <div className="absolute top-0 -left-4 w-72 h-72 bg-slate-200 rounded-full mix-blend-multiply filter blur-xl opacity-40 animate-blob dark:bg-slate-600/20"></div>
        <div className="absolute top-0 -right-4 w-72 h-72 bg-blue-200 rounded-full mix-blend-multiply filter blur-xl opacity-40 animate-blob animation-delay-2000 dark:bg-blue-600/20"></div>
        <div className="absolute -bottom-8 left-20 w-72 h-72 bg-green-200 rounded-full mix-blend-multiply filter blur-xl opacity-40 animate-blob animation-delay-4000 dark:bg-green-600/20"></div>
      </div>
      
      {/* Content with glassmorphism */}
      <div className="relative z-10 p-4 font-body">
        <div className="max-w-6xl mx-auto">
          <DebtManager />
        </div>
      </div>
    </div>
  );
}
