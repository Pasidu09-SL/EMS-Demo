import axios from 'axios';
import { demoAdapter } from './demo-api';
export const apiClient = axios.create({ adapter: demoAdapter, transformRequest: (data) => data });
