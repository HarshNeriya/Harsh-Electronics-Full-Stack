import tailwindcss from '@tailwindcss/vite';
export default {
  plugins:[tailwindcss()],
  esbuild:{jsx:'automatic'},
  resolve:{preserveSymlinks:true},
  server:{proxy:{'/api':'http://127.0.0.1:3001'}},
  preview:{proxy:{'/api':'http://127.0.0.1:3001'}},
};