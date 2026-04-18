import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, Variants } from "framer-motion";
import { useAuth } from "@/services/auth.context";
import { AppBrand } from "@/components/AppBrand";
import { useI18n } from "@/i18n";

export default function Index() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useAuth();
  const { t } = useI18n();

  const fadeUp: Variants = {
    hidden: { opacity: 0, y: 20 },
    show: (i: number) => ({
      opacity: 1, y: 0,
      transition: { delay: i * 0.15, duration: 0.6, ease: "easeOut" }
    })
  };

  // If already logged in, skip landing and go straight to dashboard
  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, isLoading, navigate]);

  // Show nothing while checking auth to avoid flash
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <span className="material-symbols-outlined text-primary text-4xl animate-spin">progress_activity</span>
      </div>
    );
  }

  return (
    <div className="bg-background text-on-surface font-body antialiased">
      {/* Top Navigation Bar — exact Stitch design */}
      <motion.nav
        initial={{ y: -100 }} animate={{ y: 0 }}
        transition={{ type: "spring", stiffness: 100, damping: 20 }}
        className="fixed top-0 w-full z-50 bg-emerald-50/80 dark:bg-emerald-950/80 backdrop-blur-xl shadow-sm shadow-emerald-900/5 transition-all duration-300"
      >
        <div className="flex justify-between items-center h-16 px-8 w-full max-w-screen-2xl mx-auto">
          <div className="flex items-center gap-8">
            <AppBrand
              iconClassName="h-9 w-9 rounded-lg"
              textClassName="text-xl font-bold text-emerald-900 dark:text-emerald-50 tracking-tight"
            />
            <div className="hidden md:flex gap-6 items-center">
              <a className="text-emerald-900 dark:text-emerald-50 border-b-2 border-emerald-900 dark:border-emerald-50 pb-1 font-sans tracking-tight text-sm font-medium" href="#hero">{t('Home')}</a>
              <a className="text-emerald-700/70 dark:text-emerald-300/70 hover:text-emerald-900 dark:hover:text-emerald-50 transition-colors text-sm font-medium" href="#features">{t('Features')}</a>
              <a className="text-emerald-700/70 dark:text-emerald-300/70 hover:text-emerald-900 dark:hover:text-emerald-50 transition-colors text-sm font-medium" href="#impact">{t('Impact')}</a>
              <a className="text-emerald-700/70 dark:text-emerald-300/70 hover:text-emerald-900 dark:hover:text-emerald-50 transition-colors text-sm font-medium" href="#cta">{t('Contact')}</a>
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="hidden md:flex items-center bg-surface-container px-4 py-2 rounded-full">
              <span className="material-symbols-outlined text-outline text-sm">search</span>
              <input className="bg-transparent border-none focus:ring-0 text-sm ml-2 w-48" placeholder={t('Search...')} type="text"/>
            </div>
            <div className="flex items-center gap-4">
              <motion.button
                whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
                onClick={() => navigate('/login')}
                className="px-5 py-2 bg-primary text-on-primary font-bold rounded-full text-sm shadow-md hover:bg-primary-container hover:text-on-primary-container transition-all"
              >
                {t('Sign In')}
              </motion.button>
            </div>
          </div>
        </div>
      </motion.nav>

      <main className="pt-16 pb-24">
        {/* Hero Section */}
        <section id="hero" className="relative min-h-[921px] flex items-center overflow-hidden bg-primary px-8">
          <div className="absolute inset-0 z-0">
            <img alt="Rural Healthcare Hero" className="w-full h-full object-cover opacity-80" referrerPolicy="no-referrer" crossOrigin="anonymous" src="https://lh3.googleusercontent.com/aida/ADBb0uhQs6Takf34mbrnlk3Saq77DisxIO-W6512biaMCO1wtDBUQ9IqUikhkG1cD4x3-lXFIihY2BmyYkboCw2nBuEAMa2A9u0gGvjq_ef6GNhH6QV8MM5mEzF7ywanp0onT6t06jXtbZv9ZCAAHkaZ2DG9OSaDzUHJZXm8Y0eGYNow9h-to0-6VAdjVxn9cGdAxUaDqeNVKPDtk42IvlJrvXMtRPEqOOOMiWX8aYsE3UTPpAX7HRbI52A2FnEal_m_FyAlWnzbTPKvDw"/>
            <div className="absolute inset-0 bg-gradient-to-r from-primary/90 via-primary/40 to-transparent"></div>
          </div>
          <div className="relative z-10 max-w-screen-2xl mx-auto w-full grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <motion.div custom={0} variants={fadeUp} initial="hidden" animate="show" className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-primary-container text-on-primary-container border border-primary-fixed-dim/20">
                <span className="material-symbols-outlined text-sm">verified</span>
                <span className="text-xs font-bold tracking-widest uppercase">{t('Pioneering Health Equity')}</span>
              </motion.div>
              <motion.h1 custom={1} variants={fadeUp} initial="hidden" animate="show" className="text-[3.5rem] font-bold leading-[1.1] text-on-primary tracking-tight">
                {t('Empowering the Frontline of')} <br/>{t('Rural Healthcare')}
              </motion.h1>
              <motion.p custom={2} variants={fadeUp} initial="hidden" animate="show" className="text-lg text-white font-medium max-w-xl leading-relaxed drop-shadow-sm">
                {t('Advanced clinical intelligence for Community Health Workers, built for the real world. Transforming every consultation into a life-saving intervention.')}
              </motion.p>
              <motion.div custom={3} variants={fadeUp} initial="hidden" animate="show" className="flex flex-wrap gap-4 pt-4">
                <motion.button
                  whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
                  onClick={() => navigate('/login')}
                  className="px-8 py-4 bg-primary-fixed text-on-primary-fixed font-bold rounded-xl flex items-center gap-3 hover:bg-primary-fixed-dim transition-all shadow-lg shadow-primary/20 group"
                >
                  {t('Get Started')}
                  <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform">arrow_forward</span>
                </motion.button>
                <button className="px-8 py-4 bg-white/20 backdrop-blur-md text-on-primary font-bold rounded-xl flex items-center gap-3 hover:bg-white/30 transition-all border border-white/20">
                  <span className="material-symbols-outlined">play_circle</span>
                  {t('Watch the Vision')}
                </button>
              </motion.div>
            </div>
            {/* Floating Editorial Card */}
            <motion.div
              initial={{ opacity: 0, x: 50, rotate: 2 }}
              animate={{ opacity: 1, x: 0, rotate: 0 }}
              transition={{ duration: 1, delay: 0.5 }}
              className="hidden lg:block relative"
            >
              <div className="absolute -top-12 -right-12 w-64 h-64 bg-tertiary-container rounded-full blur-[100px] opacity-30"></div>
              <div className="bg-surface-container-lowest/80 backdrop-blur-2xl p-8 rounded-2xl shadow-2xl relative border border-white/20">
                <div className="flex items-start justify-between mb-8">
                  <div>
                    <p className="text-xs font-bold text-tertiary uppercase tracking-widest mb-1">Live Telemetry</p>
                    <h3 className="text-xl font-bold text-primary">Regional Health Index</h3>
                  </div>
                  <span className="material-symbols-outlined text-tertiary-container text-4xl">monitoring</span>
                </div>
                <div className="space-y-6">
                  <motion.div whileHover={{ scale: 1.02 }} className="flex items-center justify-between p-4 bg-surface-container-low rounded-xl transition-transform">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-primary">
                        <span className="material-symbols-outlined">person_add</span>
                      </div>
                      <div>
                        <p className="text-xs text-secondary">{t('New Registrations')}</p>
                        <p className="font-bold text-on-surface">+1,240</p>
                      </div>
                    </div>
                    <span className="text-primary text-xs font-bold">+12%</span>
                  </motion.div>
                  <motion.div whileHover={{ scale: 1.02 }} className="flex items-center justify-between p-4 bg-surface-container-low rounded-xl transition-transform">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center text-tertiary">
                        <span className="material-symbols-outlined">vaccines</span>
                      </div>
                      <div>
                        <p className="text-xs text-secondary">{t('Immunization Rate')}</p>
                        <p className="font-bold text-on-surface">94.2%</p>
                      </div>
                    </div>
                    <span className="text-tertiary text-xs font-bold">{t('Target Met')}</span>
                  </motion.div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Impact Section */}
        <section id="impact" className="max-w-screen-2xl mx-auto px-8 -mt-20 relative z-20">
          <motion.div
            initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.6 }}
            className="bg-surface-container-lowest rounded-2xl p-12 shadow-sm shadow-emerald-900/5 grid md:grid-cols-4 gap-8"
          >
            <div className="space-y-2 border-r border-surface-variant/30 pr-8">
              <p className="text-[2.5rem] font-bold text-primary tracking-tighter">50,000+</p>
              <p className="text-sm font-semibold text-secondary uppercase tracking-widest">Lives Impacted</p>
              <p className="text-xs text-outline leading-relaxed">Across 4 states in North India, improving maternal and neonatal care.</p>
            </div>
            <div className="space-y-2 border-r border-surface-variant/30 pr-8">
              <p className="text-[2.5rem] font-bold text-primary tracking-tighter">85%</p>
              <p className="text-sm font-semibold text-secondary uppercase tracking-widest">Faster Diagnostics</p>
              <p className="text-xs text-outline leading-relaxed">Reducing triage time through localized AI-driven decision support.</p>
            </div>
            <div className="space-y-2 border-r border-surface-variant/30 pr-8">
              <p className="text-[2.5rem] font-bold text-primary tracking-tighter">1,200</p>
              <p className="text-sm font-semibold text-secondary uppercase tracking-widest">Active ASHA Nodes</p>
              <p className="text-xs text-outline leading-relaxed">Digital workers connected to real-time clinical mentorship networks.</p>
            </div>
            <div className="space-y-2">
              <p className="text-[2.5rem] font-bold text-tertiary tracking-tighter">0%</p>
              <p className="text-sm font-semibold text-secondary uppercase tracking-widest">Data Latency</p>
              <p className="text-xs text-outline leading-relaxed">Optimized for low-bandwidth zones with edge-first data processing.</p>
            </div>
          </motion.div>
        </section>

        {/* Bento Grid Insights */}
        <section id="features" className="max-w-screen-2xl mx-auto px-8 pt-24 space-y-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.6 }}
            className="max-w-3xl"
          >
            <h2 className="text-[2rem] font-bold text-primary leading-tight mb-4">{t('Precision Intelligence for the Rural Continuum')}</h2>
            <p className="text-secondary leading-relaxed">{t('Our platform bridges the gap between sophisticated clinical protocols and the practical realities of fieldwork. No more paper trails, just pure clinical insight.')}</p>
          </motion.div>

          <div className="bento-grid">
            {/* Large Feature Card */}
            <motion.div
              initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }} transition={{ duration: 0.6 }}
              className="col-span-12 lg:col-span-7 bg-surface-container-low rounded-xl overflow-hidden relative group min-h-[400px]"
            >
              <div className="absolute inset-0">
                <img alt="Clinical Interface" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 opacity-40" referrerPolicy="no-referrer" crossOrigin="anonymous" src="https://lh3.googleusercontent.com/aida/ADBb0ugy5PD6lHgju9q7Y8tv9r83SO64oCD9DMKwHRwOhX2vDA-22us8lrwZTAK7JAAOJnqfGrj9MQ4QFsFMREuYU3wrso3Mqe3xr8-kAqZJqm_Nbo_MlSsaSo0GFCE7MBqjcVJn4EY3gEX8u65v2g5-J1c2m41RP1gDEwxUnnfPDaSN4Cyb1C7P-Fr7affuSVCUT7MqepDUBBhLkDeaUZMyntafZTx0tN5141nHAaWSaT34KymGIER5KyAzbmCJhLOEyqds2hng9hF7"/>
              </div>
              <div className="relative p-10 h-full flex flex-col justify-between bg-white/20 backdrop-blur-[2px]">
                <div>
                  <span className="px-3 py-1 bg-primary text-on-primary text-xs font-bold rounded-full mb-4 inline-block shadow-sm">{t('CORE MODULE')}</span>
                  <h3 className="text-3xl font-bold text-primary mb-4 drop-shadow-md">{t('Intelligent Case Management')}</h3>
                  <p className="text-on-surface font-semibold max-w-md leading-relaxed drop-shadow-sm">{t('Automated risk stratification for high-risk pregnancies and chronic conditions, ensuring no patient is ever overlooked.')}</p>
                </div>
                <div className="flex items-center gap-4">
                  <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={() => navigate('/login')} className="bg-primary text-on-primary px-6 py-3 rounded-lg font-bold text-sm shadow-lg">{t('Explore Feature')}</motion.button>
                </div>
              </div>
            </motion.div>

            {/* Secondary Feature */}
            <motion.div
              initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }} transition={{ duration: 0.6, delay: 0.1 }}
              className="col-span-12 md:col-span-6 lg:col-span-5 bg-tertiary-container/10 border border-tertiary-container/5 rounded-xl p-10 flex flex-col justify-between overflow-hidden"
            >
              <div>
                <div className="w-14 h-14 bg-tertiary-container text-on-tertiary rounded-2xl flex items-center justify-center mb-6 shadow-lg shadow-tertiary-container/20">
                  <span className="material-symbols-outlined text-3xl">videocam</span>
                </div>
                <h3 className="text-2xl font-bold text-tertiary mb-3">{t('Tele-Mentorship')}</h3>
                <p className="text-on-surface-variant leading-relaxed">{t('Instant video linkage to specialists for real-time guidance during complex cases, directly within the workflow.')}</p>
              </div>
              <div className="mt-8">
                <p className="text-[2rem] font-bold text-tertiary">24/7</p>
                <p className="text-xs font-bold text-on-surface-variant/60 uppercase tracking-widest">{t('Expert Availability')}</p>
              </div>
            </motion.div>

            {/* Triple Minor Cards */}
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }} className="col-span-12 md:col-span-6 lg:col-span-4 bg-surface-container-high rounded-xl p-8">
              <span className="material-symbols-outlined text-primary text-4xl mb-4">offline_pin</span>
              <h4 className="text-xl font-bold text-primary mb-2">{t('Offline First')}</h4>
              <p className="text-sm text-on-surface-variant">{t('Seamless data capture without internet. Syncs automatically when a signal is detected.')}</p>
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.1 }} className="col-span-12 md:col-span-6 lg:col-span-4 bg-surface-container-high rounded-xl p-8">
              <span className="material-symbols-outlined text-primary text-4xl mb-4">interpreter_mode</span>
              <h4 className="text-xl font-bold text-primary mb-2">{t('Multi-Lingual Voice')}</h4>
              <p className="text-sm text-on-surface-variant">{t('Voice-guided clinical forms available in 12 regional Indian languages for ease of use.')}</p>
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.2 }} className="col-span-12 md:col-span-6 lg:col-span-4 bg-surface-container-high rounded-xl p-8">
              <span className="material-symbols-outlined text-primary text-4xl mb-4">analytics</span>
              <h4 className="text-xl font-bold text-primary mb-2">{t('Insight Dashboard')}</h4>
              <p className="text-sm text-on-surface-variant">{t('Aggregated data for block and district supervisors to identify health outbreaks instantly.')}</p>
            </motion.div>
          </div>
        </section>

        {/* Newsletter / CTA Section */}
        <section id="cta" className="max-w-screen-2xl mx-auto px-8 pt-24">
          <motion.div
            initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.6 }}
            className="bg-primary-container rounded-2xl p-16 flex flex-col md:flex-row items-center justify-between gap-12 overflow-hidden relative"
          >
            <div className="absolute right-0 top-0 w-1/2 h-full opacity-10">
              <span className="material-symbols-outlined text-[20rem] translate-x-24 -translate-y-24">health_and_safety</span>
            </div>
            <div className="relative z-10">
              <h2 className="text-3xl md:text-4xl font-bold text-on-primary-container mb-6">{t('Ready to transform your healthcare network?')}</h2>
              <p className="text-on-primary-container/80 text-lg max-w-xl">{t('Join the dozens of NGOs and State Governments leveraging ArogyaSahayak to save lives at the last mile.')}</p>
            </div>
            <div className="relative z-10 flex flex-col sm:flex-row gap-4 w-full md:w-auto">
              <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={() => navigate('/login')} className="px-10 py-5 bg-surface-container-lowest text-primary font-bold rounded-xl hover:bg-emerald-50 transition-all whitespace-nowrap">{t('Get Started Free')}</motion.button>
              <button className="px-10 py-5 bg-primary border border-on-primary-container/20 text-on-primary font-bold rounded-xl hover:bg-primary/80 transition-all whitespace-nowrap">{t('Book a Demo')}</button>
            </div>
          </motion.div>
        </section>
      </main>

      {/* Bottom Navigation for Mobile */}
      <nav className="md:hidden fixed bottom-0 left-0 w-full z-50 bg-emerald-50/90 dark:bg-emerald-950/90 backdrop-blur-lg shadow-[0_-8px_30px_rgba(0,82,53,0.08)] border-t border-emerald-100 dark:border-emerald-900 px-6 pt-3 pb-8 flex justify-around items-center">
        <a href="#hero" className="flex flex-col items-center justify-center bg-emerald-200 dark:bg-emerald-800 text-emerald-900 dark:text-emerald-50 rounded-2xl px-5 py-1.5 transition-transform active:scale-95">
          <span className="material-symbols-outlined">home_health</span>
          <span className="text-[10px] font-bold uppercase tracking-widest mt-1">{t('Home')}</span>
        </a>
        <a href="#features" className="flex flex-col items-center justify-center text-emerald-700/60 dark:text-emerald-300/60 hover:text-emerald-900 transition-transform active:scale-95">
          <span className="material-symbols-outlined">medical_services</span>
          <span className="text-[10px] font-bold uppercase tracking-widest mt-1">{t('Features')}</span>
        </a>
        <a href="#impact" className="flex flex-col items-center justify-center text-emerald-700/60 dark:text-emerald-300/60 hover:text-emerald-900 transition-transform active:scale-95">
          <span className="material-symbols-outlined">event_note</span>
          <span className="text-[10px] font-bold uppercase tracking-widest mt-1">{t('Impact')}</span>
        </a>
        <button onClick={() => navigate('/login')} className="flex flex-col items-center justify-center text-emerald-700/60 dark:text-emerald-300/60 hover:text-emerald-900 transition-transform active:scale-95">
          <span className="material-symbols-outlined">person</span>
          <span className="text-[10px] font-bold uppercase tracking-widest mt-1">{t('Sign In')}</span>
        </button>
      </nav>

      {/* Footer */}
      <footer className="bg-surface-container-low border-t border-surface-variant/30 py-20 px-8">
        <div className="max-w-screen-2xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-12">
          <div className="col-span-1 md:col-span-2">
            <AppBrand className="mb-6" iconClassName="h-10 w-10 rounded-lg" textClassName="text-2xl font-bold text-primary" />
            <p className="text-secondary max-w-sm leading-relaxed mb-8">{t('A social enterprise dedicated to solving the rural healthcare delivery gap through advanced digital infrastructure and clinical intelligence.')}</p>
            <div className="flex gap-4">
              <button className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-primary hover:bg-primary hover:text-on-primary transition-all"><span className="material-symbols-outlined">public</span></button>
              <button className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-primary hover:bg-primary hover:text-on-primary transition-all"><span className="material-symbols-outlined">alternate_email</span></button>
            </div>
          </div>
          <div>
            <h5 className="font-bold text-on-surface mb-6 uppercase tracking-widest text-sm">{t('Platform')}</h5>
            <ul className="space-y-4 text-sm text-secondary">
              <li><button className="hover:text-primary transition-colors">{t('Case Management')}</button></li>
              <li><button className="hover:text-primary transition-colors">{t('Telemedicine')}</button></li>
              <li><button className="hover:text-primary transition-colors">{t('Data Analytics')}</button></li>
              <li><button className="hover:text-primary transition-colors">{t('Integration API')}</button></li>
            </ul>
          </div>
          <div>
            <h5 className="font-bold text-on-surface mb-6 uppercase tracking-widest text-sm">{t('Company')}</h5>
            <ul className="space-y-4 text-sm text-secondary">
              <li><button className="hover:text-primary transition-colors">{t('Our Impact')}</button></li>
              <li><button className="hover:text-primary transition-colors">{t('Vision')}</button></li>
              <li><button className="hover:text-primary transition-colors">{t('Research Partners')}</button></li>
              <li><button className="hover:text-primary transition-colors">{t('Contact')}</button></li>
            </ul>
          </div>
        </div>
        <div className="max-w-screen-2xl mx-auto pt-20 mt-20 border-t border-surface-variant/30 flex flex-col md:flex-row justify-between items-center gap-6">
          <p className="text-xs text-outline">{t('© 2024 ArogyaSahayak. All Rights Reserved. Built for Rural Impact.')}</p>
          <div className="flex gap-8 text-xs text-outline font-semibold">
            <button className="hover:text-primary transition-colors">{t('Privacy Policy')}</button>
            <button className="hover:text-primary transition-colors">{t('Terms of Service')}</button>
            <button className="hover:text-primary transition-colors">{t('Ethics & Compliance')}</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
