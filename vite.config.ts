import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({base:'./',plugins:[react()],build:{rollupOptions:{input:{game:'index.html',inkLab:'ink-lab.html'}}},server:{host:true,port:5173,strictPort:true,allowedHosts:['.sprites.app','.dls.so','.e2b.app']},preview:{allowedHosts:['.sprites.app','.dls.so','.e2b.app']}});