import { Switch } from '@heroui/react'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@renderer/components/ui/tabs'
import SettingCard from '@renderer/components/base/base-setting-card'
import SettingItem from '@renderer/components/base/base-setting-item'
import { useControledMihomoConfig } from '@renderer/hooks/use-controled-mihomo-config'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

const GeoData: React.FC = () => {
  const { t } = useTranslation()
  const { controledMihomoConfig, patchControledMihomoConfig } = useControledMihomoConfig()
  const {
    'geox-url': geoxUrl = {
      geoip: 'https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geoip-lite.dat',
      geosite: 'https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geosite.dat',
      mmdb: 'https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geoip.metadb',
      asn: 'https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/GeoLite2-ASN.mmdb'
    },
    'geodata-mode': geoMode = true,
    'geo-auto-update': geoAutoUpdate = true,
    'geo-update-interval': geoUpdateInterval = 24
  } = controledMihomoConfig || {}
  const [geoipInput, setGeoIpInput] = useState(geoxUrl.geoip)
  const [geositeInput, setGeositeInput] = useState(geoxUrl.geosite)
  const [mmdbInput, setMmdbInput] = useState(geoxUrl.mmdb)
  const [asnInput, setAsnInput] = useState(geoxUrl.asn)

  return (
    <SettingCard title="GeoData">
      <SettingItem title={t('resources.geoData.geoip')} divider>
        <div className="flex items-center gap-2">
          {geoipInput !== geoxUrl.geoip && (
            <Button
              size="sm"
              onClick={() => {
                patchControledMihomoConfig({ 'geox-url': { ...geoxUrl, geoip: geoipInput } })
              }}
            >
              {t('common.confirm')}
            </Button>
          )}
          <Input
            className="w-[155px] max-w-full"
            value={geoipInput ?? ''}
            onChange={(e) => setGeoIpInput(e.target.value)}
          />
        </div>
      </SettingItem>
      <SettingItem title={t('resources.geoData.geosite')} divider>
        <div className="flex items-center gap-2">
          {geositeInput !== geoxUrl.geosite && (
            <Button
              size="sm"
              onClick={() => {
                patchControledMihomoConfig({ 'geox-url': { ...geoxUrl, geosite: geositeInput } })
              }}
            >
              {t('common.confirm')}
            </Button>
          )}
          <Input
            className="w-[155px] max-w-full"
            value={geositeInput ?? ''}
            onChange={(e) => setGeositeInput(e.target.value)}
          />
        </div>
      </SettingItem>
      <SettingItem title={t('resources.geoData.mmdb')} divider>
        <div className="flex items-center gap-2">
          {mmdbInput !== geoxUrl.mmdb && (
            <Button
              size="sm"
              onClick={() => {
                patchControledMihomoConfig({ 'geox-url': { ...geoxUrl, mmdb: mmdbInput } })
              }}
            >
              {t('common.confirm')}
            </Button>
          )}
          <Input
            className="w-[155px] max-w-full"
            value={mmdbInput ?? ''}
            onChange={(e) => setMmdbInput(e.target.value)}
          />
        </div>
      </SettingItem>
      <SettingItem title={t('resources.geoData.asn')} divider>
        <div className="flex items-center gap-2">
          {asnInput !== geoxUrl.asn && (
            <Button
              size="sm"
              onClick={() => {
                patchControledMihomoConfig({ 'geox-url': { ...geoxUrl, asn: asnInput } })
              }}
            >
              {t('common.confirm')}
            </Button>
          )}
          <Input
            className="w-[155px] max-w-full"
            value={asnInput ?? ''}
            onChange={(e) => setAsnInput(e.target.value)}
          />
        </div>
      </SettingItem>
      <SettingItem title={t('resources.geoData.mode')} divider>
        <Tabs
          value={geoMode ? 'dat' : 'db'}
          onValueChange={(key) => {
            patchControledMihomoConfig({ 'geodata-mode': key === 'dat' })
          }}
        >
          <TabsList>
            <TabsTrigger value="db">db</TabsTrigger>
            <TabsTrigger value="dat">dat</TabsTrigger>
          </TabsList>
        </Tabs>
      </SettingItem>
      <SettingItem title={t('resources.geoData.autoUpdate')} divider={geoAutoUpdate}>
        <Switch
          size="sm"
          isSelected={geoAutoUpdate}
          onValueChange={(v) => {
            patchControledMihomoConfig({ 'geo-auto-update': v })
          }}
        />
      </SettingItem>
      {geoAutoUpdate && (
        <SettingItem title={t('resources.geoData.updateInterval')}>
          <Input
            type="number"
            className="w-25"
            value={(geoUpdateInterval ?? 24).toString()}
            onChange={(e) => {
              const nextInterval = Number.parseInt(e.target.value, 10)
              if (Number.isNaN(nextInterval)) return
              patchControledMihomoConfig({ 'geo-update-interval': nextInterval })
            }}
          />
        </SettingItem>
      )}
    </SettingCard>
  )
}

export default GeoData
