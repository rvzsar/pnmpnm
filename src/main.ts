import { mount } from 'svelte';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn.css';
import App from './App.svelte';
import './app.css';
import { inject } from '@vercel/analytics';

inject();

const app = mount(App, { target: document.getElementById('app')! });

export default app;