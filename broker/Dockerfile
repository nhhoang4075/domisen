FROM eclipse-mosquitto:2.0.22

COPY broker/railway.conf /mosquitto/config/mosquitto.conf
COPY broker/start.sh /start.sh
ENTRYPOINT ["sh", "/start.sh"]
