FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY server ./server
COPY dist ./dist
COPY audio ./audio
ENV PORT=8080 AGRI_DATA=/data
EXPOSE 8080
CMD ["node","server/server.js"]
