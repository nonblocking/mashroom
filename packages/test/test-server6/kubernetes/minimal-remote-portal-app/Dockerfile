FROM node:26.15.1-slim
WORKDIR /opt/app
COPY ./public ./public
COPY package*.json ./
RUN npm ci --omit=dev
EXPOSE 8008
CMD ["npm", "start"]
