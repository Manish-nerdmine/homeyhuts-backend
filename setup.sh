echo "*****Homet huts setup started*****"

echo "*****Installing common node modules*****"
pnpm install --no-frozen-lockfile

cd apps/auth
chmod +x *.sh
./setup.sh
cd ../../

cd apps/notifications
chmod +x *.sh
./setup.sh
cd ../../

cd apps/files
chmod +x *.sh
./setup.sh
cd ../../

cd apps/property
chmod +x *.sh
./setup.sh
cd ../../

cd apps/booking
chmod +x *.sh
./setup.sh
cd ../../ 

cd apps/cms
chmod +x *.sh
./setup.sh

cd apps/lms
chmod +x *.sh
./setup.sh
cd ../../
